import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleCotizar } from "./handler.ts";
import { resetMercantilTokenCacheForTests } from "../_shared/mercantil.ts";
import { resetSancorTokenCacheForTests } from "./acl/mappers/prov_sancor_seguros.ts";

const entorno = {
  SUPABASE_URL: "https://db.invalid",
  SUPABASE_ANON_KEY: "anon",
  MERCANTIL_API_BASE: "https://m.invalid",
  MERCANTIL_SUBSCRIPTION_KEY: "clave",
  MERCANTIL_CLIENT_ID: "id",
  MERCANTIL_USERNAME: "canal",
  MERCANTIL_PASSWORD: "password",
  SANCOR_API_BASE: "https://s.invalid",
  SANCOR_CLIENT_ID: "id",
  SANCOR_INTERMEDIARIO_USER: "canal",
  SANCOR_INTERMEDIARIO_PASSWORD: "password",
  SANCOR_CUOTA_VERIFICADA: "true",
  // Si el handler usa el entorno en vez del convenio, los pedidos no coinciden.
  MERCANTIL_PRODUCTOR_ID: "99999",
  SANCOR_PROD_PRODUCER_CODE: "999999",
  SANCOR_UPPER_PRODUCER_CODE: "999999",
};
const riesgo = {
  ramo: "automotor",
  vehiculo: { infoauto: 170502, patente: "AB123CD", anio: 2007 },
  conductor: { dni: "30111222" },
  localidad: "Tandil",
  codigoPostal: "7000",
  sumaAsegurada: 7524000,
};
function cotizar(pas: string, datos = {}) {
  return handleCotizar(
    new Request("https://hub.invalid/cotizar", {
      method: "POST",
      headers: { authorization: "Bearer " + pas },
      body: JSON.stringify({ ...riesgo, ...datos }),
    }),
  );
}

function filas(pas: string) {
  return [
    {
      id_productor: pas,
      aseguradora: { codigo: "prov_mercantil_andina" },
      codigo_productor: pas === "a" ? "11111" : "22222",
      codigo_organizador: null,
    },
    {
      id_productor: pas,
      aseguradora: { codigo: "prov_sancor_seguros" },
      codigo_productor: pas === "a" ? "333333" : "444444",
      codigo_organizador: pas === "a" ? "555555" : "666666",
    },
  ];
}

class Transporte {
  convenios = (pas: string) => Response.json(filas(pas));
  llamadas: string[] = [];
  mercantil: number[] = [];
  porAnio = new Map<number, number[]>();
  sancor: number[][] = [];
  falla = false;
  fallaM = false;
  soloAnual = false;
  localidad = "TANDIL";
  fetch: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    const pas = headers.get("authorization")?.split(" ")[1] ?? "";
    const ruta = url.pathname;
    if (url.host === "db.invalid") {
      assertEquals(headers.get("apikey"), "anon");
      if (ruta === "/auth/v1/user") return Response.json({ id: pas });
      if (ruta === "/rest/v1/usuario") return Response.json([{ rol: "pas", estado: "activo" }]);
      assertEquals(ruta, "/rest/v1/convenio_productor");
      assertEquals(url.searchParams.get("id_productor"), "eq." + pas);
      assertEquals(url.searchParams.get("activo"), "eq.true");
      return this.convenios(pas);
    }
    this.llamadas.push(ruta);
    switch (ruta) {
      case "/credenciales/v2/":
        return Response.json({ access_token: "m", expires_in: 3600 });
      case "/v2/security/auth0/token":
        return Response.json({ id_token: "s", expires_in: 3600 });
      case "/generales/v1/localidades":
        return Response.json({ datos: [{ codigoPostal: 7000, inder: 123, nombre: "TANDIL" }] });
      case "/localities":
        return Response.json({ localities: [{ cityId: 456, cityName: this.localidad, zipCode: "7000" }] });
      case "/cotizaciones/v2/auto":
        {
          const { vehiculo, productor } = (await new Request(input, init).json());
          this.mercantil.push(productor.id);
          this.porAnio.set(vehiculo.anio, [productor.id, ...(this.porAnio.get(vehiculo.anio) ?? [])]);
        }
        if (this.fallaM) return new Response(null, { status: 500 });
        return Response.json({ resultado: [{ texto: "RC", desglose: { total: { premio: 1500 } } }] });
      case "/quotations/vehicle/automotive": {
        const { intermediary: i, vehicle } = (await new Request(input, init).json()).vehicleQuotation;
        this.sancor.push([i.prodProducerCode, i.upperProducerCode]);
        const anio = vehicle.vehicleYear;
        this.porAnio.set(anio, [...(this.porAnio.get(anio) ?? []), i.prodProducerCode, i.upperProducerCode]);
        if (this.falla) return Response.json({ code: "GSS-500-003" }, { status: 500 });
        return Response.json({
          vehicleQuotation: {
            plans: [{
              success: true,
              premium: 24000,
              quotaPremiumMonthly: this.soloAnual ? undefined : 2000,
              module: { coverageName: "RC" },
            }],
          },
        });
      }
      default:
        throw new Error("Ruta inesperada");
    }
  };
}

function prueba(nombre: string, ejecutar: (t: Transporte) => Promise<void>) {
  Deno.test(nombre, async () => {
    const original = globalThis.fetch;
    const prev = Object.fromEntries(Object.keys(entorno).map((k) => [k, Deno.env.get(k)]));
    const t = new Transporte();
    try {
      for (const [k, v] of Object.entries(entorno)) Deno.env.set(k, v);
      globalThis.fetch = t.fetch;
      await ejecutar(t);
    } finally {
      globalThis.fetch = original;
      resetMercantilTokenCacheForTests();
      resetSancorTokenCacheForTests();
      for (const k of Object.keys(entorno)) {
        if (prev[k] === undefined) Deno.env.delete(k);
        else Deno.env.set(k, prev[k]);
      }
    }
  });
}

prueba("POST /cotizar aísla códigos de dos PAS simultáneos y devuelve las cuotas", async (t) => {
  const respuestas = await Promise.all([
    cotizar("a"),
    cotizar("b", { vehiculo: { ...riesgo.vehiculo, anio: 2008 } }),
  ]);
  for (const res of respuestas) {
    assertEquals(res.status, 200);
    const planes = await res.json();
    assertEquals(planes.map((p: { prima: number }) => p.prima), [1500, 2000]);
    assertEquals(/11111|22222|333333|444444|555555|666666|30111222/.test(JSON.stringify(planes)), false);
  }
  assertEquals(t.porAnio.get(2007), [11111, 333333, 555555]);
  assertEquals(t.porAnio.get(2008), [22222, 444444, 666666]);
  assertEquals(t.mercantil.sort(), [11111, 22222]);
  assertEquals(t.sancor.sort(), [[333333, 555555], [444444, 666666]]);
});

prueba("sin convenios no llama al canal, con uno solo consulta ese", async (t) => {
  t.convenios = () => Response.json([]);
  const sin = await (await cotizar("a")).json();
  assertEquals(sin.map((p: { error: string }) => p.error), [
    "compañía no habilitada",
    "compañía no habilitada",
  ]);
  assertEquals(t.llamadas, []);
  t.convenios = () => Response.json(filas("b").slice(1));
  const solo = await (await cotizar("b")).json();
  assertEquals(solo[0].error, "compañía no habilitada");
  assertEquals(solo[1].prima, 2000);
  assertEquals(t.mercantil, []);
});

prueba("rechaza suplantación, convenios ajenos y fallos de lectura", async (t) => {
  assertEquals((await cotizar("a", { id_productor: "b" })).status, 400);
  for (const carga of [filas("b"), [{ id_productor: "a", aseguradora: null }]]) {
    t.convenios = () => Response.json(carga);
    assertEquals((await cotizar("a")).status, 503);
  }
  t.convenios = () => new Response("interno", { status: 500 });
  assertEquals((await cotizar("a")).status, 503);
  assertEquals(t.llamadas, []);
});

prueba("Mercantil se conserva ante GSS-500-003, cuota ausente o localidad diferente", async (t) => {
  t.falla = true;
  for (const caso of ["fallo", "anual", "localidad"]) {
    t.falla = caso === "fallo";
    t.soloAnual = caso === "anual";
    if (caso === "localidad") t.localidad = "OTRA";
    const [m, s] = await (await cotizar("a")).json();
    assertEquals(m.prima, 1500);
    assertEquals(!!s.error && s.estimado && s.prima === 0, true);
  }
  assertEquals(t.sancor.length, 2);
});

prueba("sin equivalencia, DNI u organizador no cotiza Sancor ni usa los códigos fijos", async (t) => {
  Deno.env.delete("SANCOR_CUOTA_VERIFICADA");
  await cotizar("a");
  Deno.env.set("SANCOR_CUOTA_VERIFICADA", "true");
  await cotizar("a", { conductor: undefined });
  t.convenios = () => Response.json(filas("a").map((f) => ({ ...f, codigo_organizador: null })));
  await cotizar("a");
  assertEquals(t.sancor, []);
  assertEquals(t.llamadas.includes("/v2/security/auth0/token"), false);
  assertEquals(t.mercantil.length, 3);
});

prueba("con suma asegurada 0 o negativa no consulta a Sancor y Mercantil cotiza", async (t) => {
  for (const sumaAsegurada of [0, -1]) {
    const [m, s] = await (await cotizar("a", { sumaAsegurada })).json();
    assertEquals(m.prima, 1500);
    assertEquals(s.error, "falta el valor del vehículo");
  }
  assertEquals(t.sancor, []);
});

prueba("un convenio ambiguo o mal formado solo bloquea su compañía", async (t) => {
  const [m, s] = filas("a");
  for (const registros of [[m, m, s], [{ ...m, codigo_productor: "123456" }, s]]) {
    t.convenios = () => Response.json(registros);
    const [error, plan] = await (await cotizar("a")).json();
    assertEquals(error.error, "proveedor no disponible");
    assertEquals(plan.prima, 2000);
  }
  assertEquals(t.mercantil, []);
  assertEquals(t.sancor.length, 2);
});

prueba("fallo de Mercantil preserva Sancor y el doble fallo no inventa precios", async (t) => {
  t.fallaM = true;
  const [m, s] = await (await cotizar("b")).json();
  assertEquals(!!m.error, true);
  assertEquals(s.prima, 2000);
  t.falla = true;
  const respuesta = await cotizar("b");
  assertEquals(respuesta.status, 200);
  const ambos = await respuesta.json();
  assertEquals(ambos.length, 2);
  for (const p of ambos) assertEquals(!!p.error && p.estimado && p.prima === 0, true);
});

prueba("ambas compañías cotizan con el convenio sin códigos globales", async (t) => {
  Deno.env.delete("MERCANTIL_PRODUCTOR_ID");
  Deno.env.delete("SANCOR_PROD_PRODUCER_CODE");
  Deno.env.delete("SANCOR_UPPER_PRODUCER_CODE");
  const respuesta = await cotizar("a");
  assertEquals(respuesta.status, 200);
  assertEquals(t.mercantil, [11111]);
  assertEquals(t.sancor, [[333333, 555555]]);
});
