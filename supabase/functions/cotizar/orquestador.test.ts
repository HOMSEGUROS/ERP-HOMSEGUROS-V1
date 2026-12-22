import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { Orquestador, TIEMPO_ESPERA_GLOBAL_MS } from "./orquestador.ts";
import type {
  CotizacionCanonica,
  IProveedorACL,
  SolicitudCotizacion,
} from "../_shared/types.ts";

const solicitud: SolicitudCotizacion = {
  ramo: "automotor",
  conductor: { dni: "30111222", fechaNacimiento: "1990-01-01" },
  coberturaDeseada: "terceros",
};

function plan(proveedorId: string, cobertura: string): CotizacionCanonica {
  return {
    proveedorId,
    prima: 10,
    moneda: "ARS",
    cobertura,
    vigenciaDesde: "2026-01-01",
    vigenciaHasta: "2027-01-01",
    estimado: false,
  };
}

class AclOk implements IProveedorACL {
  constructor(
    readonly proveedorId: string,
    private readonly planes: CotizacionCanonica[]
  ) {}
  cotizar(): Promise<CotizacionCanonica[]> {
    return Promise.resolve(this.planes);
  }
}

class AclFalla implements IProveedorACL {
  readonly proveedorId = "prov_falla";
  cotizar(): Promise<CotizacionCanonica[]> {
    return Promise.reject(new Error("timeout proveedor"));
  }
}

Deno.test("lista vacía devuelve array vacío", async () => {
  const orq = new Orquestador([]);
  const out = await orq.cotizarEnParalelo(solicitud);
  assertEquals(out, []);
});

Deno.test("aplana planes de varios ACL fulfilled", async () => {
  const orq = new Orquestador([
    new AclOk("a", [plan("a", "A1"), plan("a", "A2")]),
    new AclOk("b", [plan("b", "B1")]),
  ]);
  const out = await orq.cotizarEnParalelo(solicitud);
  assertEquals(out.map((p) => p.cobertura), ["A1", "A2", "B1"]);
});

Deno.test("un rechazo no tumba al resto y usa proveedorId", async () => {
  const orq = new Orquestador([
    new AclOk("a", [plan("a", "A1")]),
    new AclFalla(),
  ]);
  const out = await orq.cotizarEnParalelo(solicitud);
  assertEquals(out.length, 2);
  assertEquals(out[0].cobertura, "A1");
  assertEquals(out[1].proveedorId, "prov_falla");
  assertEquals(out[1].estimado, true);
  assertEquals(out[1].prima, 0);
  assertEquals(out[1].error, "proveedor no disponible");
});

class AclCuelga implements IProveedorACL {
  readonly proveedorId = "prov_lento";
  cotizar(): Promise<CotizacionCanonica[]> {
    return new Promise(() => {});
  }
}

Deno.test({
  name: "ACL que ignora AbortSignal no extiende la respuesta (CA-17)",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const inicio = Date.now();
    const orq = new Orquestador(
      [new AclOk("prov_rapido", [plan("prov_rapido", "R1")]), new AclCuelga()],
      40,
    );
    const out = await orq.cotizarEnParalelo(solicitud);
    const ms = Date.now() - inicio;
    assertEquals(ms < 1000, true);
    assertEquals(out.some((p) => p.proveedorId === "prov_rapido" && p.cobertura === "R1"), true);
    const lento = out.find((p) => p.proveedorId === "prov_lento");
    assertEquals(lento?.estimado, true);
    assertEquals(lento?.prima, 0);
    assertEquals(lento?.error, "sin respuesta del proveedor");
  },
});

class AclLento implements IProveedorACL {
  readonly proveedorId = "prov_lento";
  private timer?: ReturnType<typeof setTimeout>;
  constructor(private readonly demoraMs: number) {}
  cotizar(): Promise<CotizacionCanonica[]> {
    return new Promise((resolve) => {
      this.timer = setTimeout(() => resolve([plan("prov_lento", "plan")]), this.demoraMs);
    });
  }
  cancelarDemora() {
    clearTimeout(this.timer);
  }
}

Deno.test("el timeout por defecto sigue siendo 4 s globales (ADR-009)", () => {
  assertEquals(TIEMPO_ESPERA_GLOBAL_MS, 4000);
  assertEquals(new Orquestador([]).tiempoEsperaMs, 4000);
});

Deno.test("un proveedor lento responde con plan si el límite del orquestador lo alcanza (ERP-327)", async () => {
  const conLimiteAlto = await new Orquestador([new AclLento(100)], 1000).cotizarEnParalelo(solicitud);
  assertEquals(conLimiteAlto.length, 1);
  assertEquals(conLimiteAlto[0].error, undefined);
  assertEquals(conLimiteAlto[0].estimado, false);

  const lento = new AclLento(300);
  try {
    const conLimiteBajo = await new Orquestador([lento], 50).cotizarEnParalelo(solicitud);
    assertEquals(conLimiteBajo.length, 1);
    assertEquals(conLimiteBajo[0].error, "sin respuesta del proveedor");
  } finally {
    // Este doble ignora el aborto global y su demora sigue pendiente al vencer el límite.
    lento.cancelarDemora();
  }
});

// Reloj manual. Los ACL tardíos ignoran a propósito la cancelación para
// comprobar que el resultado ya entregado no se modifica.
Deno.test("ADR-018: un reloj compartido, entrega temprana y fallos parciales simétricos", async () => {
  const { orquestadorAutomotor } = await import("./handler.ts");
  for (const [demoraM, demoraS] of [[2, 19], [2, 26], [26, 2], [26, 26]]) {
    const orq = orquestadorAutomotor({});
    const eventos = new Map<number, (() => void)[]>();
    const programar = (ms: number, fn: () => void) => {
      eventos.set(ms, [...(eventos.get(ms) ?? []), fn]);
    };
    const senales: AbortSignal[] = [];
    orq.proveedores = orq.proveedores.map(({ proveedorId }, i) => ({
      proveedorId,
      cotizar: (_, signal) => new Promise((resolve) => {
        senales.push(signal);
        programar([demoraM, demoraS][i] * 1000, () => resolve([plan(proveedorId, "RC")]));
      }),
    }));
    const original = globalThis.setTimeout;
    const cancelar = globalThis.clearTimeout;
    let pendiente: Promise<CotizacionCanonica[]>;
    try {
      globalThis.setTimeout = ((fn: () => void, ms: number) => {
        programar(ms, fn);
        return 1;
      }) as typeof setTimeout;
      globalThis.clearTimeout = () => eventos.delete(25000);
      pendiente = orq.cotizarEnParalelo(solicitud);
      assertEquals(senales.length, 2);
      assertEquals(senales[0] === senales[1], true);
      assertEquals(eventos.get(25000)?.length, 1);
      let entregado = false;
      pendiente.then(() => { entregado = true; });
      const fin = Math.min(Math.max(demoraM, demoraS), 25) * 1000;
      for (const ms of [2000, 19000, 25000, 26000]) {
        eventos.get(ms)?.forEach((fn) => fn());
        await new Promise<void>((resolve) => original(resolve, 0));
        assertEquals(entregado, ms >= fin);
      }
      const resultado = await pendiente;
      assertEquals(senales[0].aborted, fin === 25000);
      assertEquals(resultado.map((p) => p.error),
        [demoraM, demoraS].map((d) => d > 25 ? "sin respuesta del proveedor" : undefined));
    } finally {
      globalThis.setTimeout = original;
      globalThis.clearTimeout = cancelar;
    }
  }
});
