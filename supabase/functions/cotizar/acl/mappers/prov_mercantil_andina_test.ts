import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  ProvMercantilAndinaACL,
  resetMercantilTokenCacheForTests,
  setMercantilNowForTests,
} from "./prov_mercantil_andina.ts";
import * as mapperMod from "./prov_mercantil_andina.ts";
import type { HttpClient } from "../../../_shared/httpClient.ts";
import { AppError, type SolicitudCotizacion } from "../../../_shared/types.ts";

const ENV_KEYS = [
  "MERCANTIL_API_BASE",
  "MERCANTIL_SUBSCRIPTION_KEY",
  "MERCANTIL_CLIENT_ID",
  "MERCANTIL_USERNAME",
  "MERCANTIL_PASSWORD",
  "MERCANTIL_PRODUCTOR_ID",
  "MERCANTIL_COMISION",
  "MERCANTIL_BONIFICACION",
  "MERCANTIL_GRANT_TYPE",
] as const;

const solicitud: SolicitudCotizacion = {
  ramo: "automotor",
  conductor: { dni: "00000000-TEST", fechaNacimiento: "1990-01-01" },
  coberturaDeseada: "terceros",
  vehiculo: { marca: "FIAT", modelo: "PALIO 1.4 FIRE ELX", anio: 2007, patente: "AA000TEST" },
  codigoPostal: "7000",
  localidad: "Tandil",
};

// Fixtures: forma real de GET /generales/v1/localidades?q=TANDIL (apidev, 2026-12-08).
// El primer resultado es de otra provincia a propósito: obliga a filtrar por código postal.
const wireLocalidades = {
  datos: [
    {
      inder: 104198,
      codigoPostal: 4198,
      separador: "-",
      nombreCorto: "EL TANDIL",
      provincia: "STA",
      nombre: "EL TANDIL",
      estado: "A",
      nombreProvincia: "SALTA",
    },
    {
      inder: 20512,
      codigoPostal: 7000,
      separador: "-",
      nombreCorto: "TANDIL",
      provincia: "B A",
      nombre: "TANDIL",
      estado: "A",
      nombreProvincia: "BUENOS AIRES",
    },
  ],
  cantidad: 2,
};

// Fixture: forma real de GET /vehiculos/v1/?q=FIAT PALIO 1.4 FIRE ELX&anio=2007&tipo=AUTO.
// Dos versiones del mismo modelo (5P y 3P): el ACL toma la primera (decisión 4 de ERP-327).
const wireVehiculos = {
  datos: [
    { codigo: 386311, nombre: "FIAT PALIO 1.4 5P FIRE ELX TOP II", propulsion: 1, infoauto: 170502 },
    { codigo: 386711, nombre: "FIAT PALIO 1.4 3P FIRE ELX", propulsion: 1, infoauto: 170499 },
  ],
  cantidad: 2,
  total: 2,
};

// Fixture: forma real de POST /cotizaciones/v2/auto (apidev, 2026-12-08), recortada a dos planes.
const wirePlanes = {
  id: 598010048,
  rama: 5,
  fecha_cotizacion: "2026-12-08T00:00Z",
  resultado: [
    {
      numero: 0,
      producto: "A",
      texto: "A - RESPONSABILIDAD CIVIL LIMITADA",
      costo: 34440.92,
      desglose: {
        total: { prima: 19616.21, iva: 5818.66, sellados: 332.49, premio: 34440.92 },
      },
      error: "",
    },
    {
      numero: 6,
      producto: "M PLUS",
      texto: "M PLUS - RCL, INC Y  ROBO TOT Y PARCIAL, ACC.TOTAL",
      costo: 59044.52,
      desglose: {
        total: { prima: 37400.1, iva: 9970.5, sellados: 560.58, premio: 59044.52 },
      },
      error: "",
    },
  ],
  advertencia: { codigo: "", descripcion: "", detalle: [] },
};

interface Llamada {
  method: string;
  path: string;
  body: unknown;
  headers?: Record<string, string>;
}

class FakeHttp {
  calls: Llamada[] = [];
  localidades: unknown = wireLocalidades;
  vehiculos: unknown = wireVehiculos;
  // Si es true, las dos búsquedas solo responden cuando ya están las dos en vuelo.
  exigirEnParalelo = false;
  private pendientes: Array<() => void> = [];
  cotizarFalla: unknown | null = null;
  cotizar401Restantes = 0;
  respuesta: unknown = wirePlanes;

  post(
    path: string,
    body: unknown,
    _signal: AbortSignal,
    headers?: Record<string, string>,
  ): Promise<unknown> {
    this.calls.push({ method: "POST", path, body, headers });
    if (path.includes("credenciales")) {
      return Promise.resolve({ access_token: "tok", expires_in: 3600 });
    }
    if (this.cotizar401Restantes > 0) {
      this.cotizar401Restantes -= 1;
      return Promise.reject(new AppError("HTTP 401", "HTTP_PROVEEDOR", 401));
    }
    if (this.cotizarFalla) return Promise.reject(this.cotizarFalla);
    return Promise.resolve(this.respuesta);
  }

  get(
    path: string,
    _signal: AbortSignal,
    headers?: Record<string, string>,
  ): Promise<unknown> {
    this.calls.push({ method: "GET", path, body: undefined, headers });
    const respuesta = path.includes("localidades") ? this.localidades : this.vehiculos;
    if (!this.exigirEnParalelo) return Promise.resolve(respuesta);
    return new Promise((resolve) => {
      this.pendientes.push(() => resolve(respuesta));
      if (this.pendientes.length === 2) this.pendientes.forEach((liberar) => liberar());
    });
  }
}

function aclCon(fake: FakeHttp): ProvMercantilAndinaACL {
  return new ProvMercantilAndinaACL(fake as unknown as HttpClient, { productorId: 83645 });
}

function signal(): AbortSignal {
  return new AbortController().signal;
}

function cargarEnv(): void {
  Deno.env.set("MERCANTIL_API_BASE", "https://example.test");
  Deno.env.set("MERCANTIL_SUBSCRIPTION_KEY", "sub-key-test");
  Deno.env.set("MERCANTIL_CLIENT_ID", "client-test");
  Deno.env.set("MERCANTIL_USERNAME", "user-test");
  Deno.env.set("MERCANTIL_PASSWORD", "pass-test");
  Deno.env.set("MERCANTIL_PRODUCTOR_ID", "83645");
  Deno.env.delete("MERCANTIL_COMISION");
  Deno.env.delete("MERCANTIL_BONIFICACION");
  Deno.env.delete("MERCANTIL_GRANT_TYPE");
}

function limpiarEnv(): void {
  for (const k of ENV_KEYS) Deno.env.delete(k);
}

function prohibirFetch(): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = () => {
    throw new Error("fetch real prohibido");
  };
  return () => {
    globalThis.fetch = original;
  };
}

function setup(): () => void {
  resetMercantilTokenCacheForTests();
  setMercantilNowForTests(() => 1_000_000);
  cargarEnv();
  const restoreFetch = prohibirFetch();
  return () => {
    restoreFetch();
    resetMercantilTokenCacheForTests();
    setMercantilNowForTests(() => Date.now());
    limpiarEnv();
  };
}

Deno.test("toProveedorRequest y toCanonical no están exportados", () => {
  const keys = Object.keys(mapperMod);
  assertEquals(keys.includes("toProveedorRequest"), false);
  assertEquals(keys.includes("toCanonical"), false);
});

Deno.test("sin codigoPostal no llama al proveedor", async () => {
  const restore = setup();
  try {
    const fake = new FakeHttp();
    const { codigoPostal: _, ...sinCp } = solicitud;
    const out = await aclCon(fake).cotizar(sinCp, signal());
    assertEquals(out.length, 1);
    assertEquals(out[0].estimado, true);
    assertEquals(out[0].error, "falta el código postal");
    assertEquals(fake.calls.length, 0);
  } finally {
    restore();
  }
});

Deno.test("variable obligatoria faltante degrada sin lanzar ni fetch", async () => {
  const restore = setup();
  try {
    Deno.env.delete("MERCANTIL_PASSWORD");
    const fake = new FakeHttp();
    const out = await aclCon(fake).cotizar(solicitud, signal());
    assertEquals(out.length, 1);
    assertEquals(out[0].error, "proveedor no disponible");
    assertEquals(out[0].estimado, true);
    assertEquals(fake.calls.length, 0);
  } finally {
    restore();
  }
});

Deno.test("cotizar mapea cada plan con prima = premio y estimado false", async () => {
  const restore = setup();
  try {
    const fake = new FakeHttp();
    const out = await aclCon(fake).cotizar(solicitud, signal());
    assertEquals(out.length, 2);
    assertEquals(out[0].proveedorId, "prov_mercantil_andina");
    assertEquals(out[0].estimado, false);
    assertEquals(out[0].error, undefined);
    assertEquals(out[0].prima, 34440.92);
    assertEquals(out[0].cobertura, "A - RESPONSABILIDAD CIVIL LIMITADA");
    assertEquals(out[1].prima, 59044.52);
    assertEquals(out[0].vigenciaDesde, "2026-12-08T00:00Z");
    assertEquals(out[0].vigenciaHasta, "2027-01-08T00:00:00.000Z");
  } finally {
    restore();
  }
});

Deno.test("body de cotizar resuelve localidad, uso/gnc y envía Bearer", async () => {
  const restore = setup();
  try {
    const fake = new FakeHttp();
    await aclCon(fake).cotizar({ ...solicitud, uso: "comercial", gnc: true }, signal());
    const cred = fake.calls.find((c) => c.path.includes("/credenciales/v2/"));
    const loc = fake.calls.find((c) => c.path.includes("/localidades"));
    const cotizar = fake.calls.find((c) => c.path.includes("/cotizaciones/v2/auto"));
    assertEquals(typeof cred?.body, "string");
    assertEquals(String(cred?.body).includes("grant_type=password"), true);
    assertEquals(loc?.path, "/generales/v1/localidades?q=TANDIL");
    const body = cotizar?.body as Record<string, unknown>;
    const localidad = body.localidad as Record<string, unknown>;
    const vehiculo = body.vehiculo as Record<string, unknown>;
    const productor = body.productor as Record<string, unknown>;
    // Toma la localidad cuyo CP coincide (7000), no la primera de la lista (EL TANDIL, 4198).
    assertEquals(localidad.id, 20512);
    assertEquals(localidad.codigo_postal, 7000);
    // Dos versiones del modelo: toma la primera (decisión 4 de ERP-327).
    assertEquals(vehiculo.infoauto, 170502);
    assertEquals(vehiculo.uso, 2);
    assertEquals(vehiculo.gnc, true);
    assertEquals(body.periodo, 1);
    assertEquals(body.cuotas, 1);
    assertEquals((body.pago as { tipo_pago: string }).tipo_pago, "C");
    assertEquals(body.comision, 10);
    assertEquals(productor.id, 83645);
    assertEquals(cotizar?.headers?.Authorization, "Bearer tok");
    assertEquals(cotizar?.headers?.["content-type"] === undefined, true);
  } finally {
    restore();
  }
});

Deno.test("con token vigente dos cotizar piden un solo JWT", async () => {
  const restore = setup();
  try {
    const fake = new FakeHttp();
    const acl = aclCon(fake);
    await acl.cotizar(solicitud, signal());
    await acl.cotizar(solicitud, signal());
    const jwt = fake.calls.filter((c) => c.path.includes("/credenciales/v2/"));
    assertEquals(jwt.length, 1);
  } finally {
    restore();
  }
});

Deno.test("renueva el token a 60s del vencimiento y no antes", async () => {
  const restore = setup();
  try {
    let ahora = 1_000_000;
    setMercantilNowForTests(() => ahora);
    const fake = new FakeHttp();
    const acl = aclCon(fake);
    await acl.cotizar(solicitud, signal());
    ahora = 1_000_000 + 3_540_000 - 1;
    await acl.cotizar(solicitud, signal());
    assertEquals(fake.calls.filter((c) => c.path.includes("/credenciales/v2/")).length, 1);
    ahora = 1_000_000 + 3_540_000;
    await acl.cotizar(solicitud, signal());
    assertEquals(fake.calls.filter((c) => c.path.includes("/credenciales/v2/")).length, 2);
  } finally {
    restore();
  }
});

Deno.test("si HttpClient lanza, cotizar devuelve un error de catálogo", async () => {
  const restore = setup();
  try {
    const fake = new FakeHttp();
    fake.cotizarFalla = new Error("https://example.test/cotizaciones boom tok sub-key-test");
    const out = await aclCon(fake).cotizar(solicitud, signal());
    assertEquals(out.length, 1);
    assertEquals(out[0].prima, 0);
    assertEquals(out[0].estimado, true);
    assertEquals(out[0].error, "proveedor no disponible");
    assertEquals(out[0].error?.includes("https://"), false);
    assertEquals(out[0].error?.includes("tok"), false);
  } finally {
    restore();
  }
});

Deno.test("401 con token cacheado reintenta una vez", async () => {
  const restore = setup();
  try {
    const fake = new FakeHttp();
    fake.cotizar401Restantes = 1;
    const out = await aclCon(fake).cotizar(solicitud, signal());
    assertEquals(out.length, 2);
    const jwt = fake.calls.filter((c) => c.path.includes("/credenciales/v2/"));
    const autos = fake.calls.filter((c) => c.path.includes("/cotizaciones/v2/auto"));
    assertEquals(jwt.length, 2);
    assertEquals(autos.length, 2);
  } finally {
    restore();
  }
});

Deno.test("401 reiterado degrada sin relanzar", async () => {
  const restore = setup();
  try {
    const fake = new FakeHttp();
    fake.cotizar401Restantes = 2;
    const out = await aclCon(fake).cotizar(solicitud, signal());
    assertEquals(out.length, 1);
    assertEquals(out[0].estimado, true);
    assertEquals(out[0].error, "proveedor no disponible");
  } finally {
    restore();
  }
});

Deno.test("localidad vacía y vehículo vacío degradan", async () => {
  const restore = setup();
  try {
    const fakeLoc = new FakeHttp();
    fakeLoc.localidades = { datos: [], cantidad: 0 };
    const sinLoc = await aclCon(fakeLoc).cotizar(solicitud, signal());
    assertEquals(sinLoc[0].error, "localidad no encontrada");

    resetMercantilTokenCacheForTests();
    const fakeVeh = new FakeHttp();
    fakeVeh.vehiculos = { datos: [], cantidad: 0, total: 0 };
    const sinVeh = await aclCon(fakeVeh).cotizar(solicitud, signal());
    assertEquals(sinVeh[0].error, "vehículo no encontrado");
  } finally {
    restore();
  }
});

Deno.test("sin localidad no llama al proveedor (la API busca por nombre)", async () => {
  const restore = setup();
  try {
    for (const localidad of [undefined, "", "   "]) {
      const fake = new FakeHttp();
      const out = await aclCon(fake).cotizar({ ...solicitud, localidad }, signal());
      assertEquals(out.length, 1);
      assertEquals(out[0].estimado, true);
      assertEquals(out[0].error, "falta la localidad");
      assertEquals(fake.calls.length, 0);
    }
  } finally {
    restore();
  }
});

Deno.test("si ninguna localidad tiene el CP pedido responde localidad no encontrada", async () => {
  const restore = setup();
  try {
    const fake = new FakeHttp();
    fake.localidades = { datos: [wireLocalidades.datos[0]], cantidad: 1 };
    const out = await aclCon(fake).cotizar(solicitud, signal());
    assertEquals(out[0].error, "localidad no encontrada");
    assertEquals(fake.calls.some((c) => c.path.includes("/cotizaciones/v2/auto")), false);
  } finally {
    restore();
  }
});

Deno.test("normaliza el nombre de la localidad: mayúsculas, sin tildes y conserva la Ñ", async () => {
  const restore = setup();
  try {
    const casos: Array<[string, string]> = [
      ["Bahía Blanca", "BAHIA%20BLANCA"],
      ["  córdoba ", "CORDOBA"],
      ["Villa  María", "VILLA%20MARIA"],
      ["Nuñez", "NU%C3%91EZ"],
    ];
    for (const [entrada, esperado] of casos) {
      const fake = new FakeHttp();
      await aclCon(fake).cotizar({ ...solicitud, localidad: entrada }, signal());
      const loc = fake.calls.find((c) => c.path.includes("/localidades"));
      assertEquals(loc?.path, `/generales/v1/localidades?q=${esperado}`);
    }
  } finally {
    restore();
  }
});

Deno.test("con vehiculo.infoauto no busca el vehículo y lo usa en la cotización", async () => {
  const restore = setup();
  try {
    const fake = new FakeHttp();
    const conInfoauto = { ...solicitud, vehiculo: { ...solicitud.vehiculo!, infoauto: 170499 } };
    const out = await aclCon(fake).cotizar(conInfoauto, signal());
    assertEquals(out.length, 2);
    assertEquals(fake.calls.some((c) => c.path.includes("/vehiculos/")), false);
    const cotizar = fake.calls.find((c) => c.path.includes("/cotizaciones/v2/auto"));
    const vehiculo = (cotizar?.body as Record<string, unknown>).vehiculo as Record<string, unknown>;
    assertEquals(vehiculo.infoauto, 170499);
  } finally {
    restore();
  }
});

Deno.test("localidad y vehículo se piden a la vez, no en serie", async () => {
  const restore = setup();
  try {
    const fake = new FakeHttp();
    fake.exigirEnParalelo = true;
    let vencio: ReturnType<typeof setTimeout> | undefined;
    const limite = new Promise<"colgado">((resolve) => {
      vencio = setTimeout(() => resolve("colgado"), 500);
    });
    const resultado = await Promise.race([aclCon(fake).cotizar(solicitud, signal()), limite]);
    clearTimeout(vencio);
    assertEquals(resultado === "colgado", false);
    assertEquals((resultado as Array<{ estimado: boolean }>)[0].estimado, false);
  } finally {
    restore();
  }
});

Deno.test("importar el módulo no exige env", () => {
  assertEquals(typeof ProvMercantilAndinaACL, "function");
});

Deno.test("fetch real en el ACL haría fallar el guard", async () => {
  const restore = setup();
  try {
    let mensaje = "";
    try {
      await globalThis.fetch("https://example.test");
    } catch (err) {
      mensaje = err instanceof Error ? err.message : String(err);
    }
    assertEquals(mensaje, "fetch real prohibido");
  } finally {
    restore();
  }
});
