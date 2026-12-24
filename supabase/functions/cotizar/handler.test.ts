import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  aclsAutomotorPorDefecto,
  handleCotizar as handleCotizarSinAutenticador,
  type HandleCotizarDeps,
  orquestadorAutomotor,
  TIEMPO_ESPERA_AUTOMOTOR_MS,
} from "./handler.ts";
import type { CotizacionCanonica, SolicitudCotizacion } from "../_shared/types.ts";

// ERP-300: los tests de forma y servicio no prueban la autenticación; usan un autenticador que deja
// pasar. La autenticación se prueba abajo (ERP-300) y en auth.test.ts.
const autenticadorQueDejaPasar = {
  autenticar: () => Promise.resolve({ ok: true as const, usuarioId: "u-1" }),
};

function handleCotizar(req: Request, deps: HandleCotizarDeps = {}): Promise<Response> {
  return handleCotizarSinAutenticador(req, { autenticador: autenticadorQueDejaPasar, ...deps });
}

const solicitudAuto: SolicitudCotizacion = {
  ramo: "automotor",
  conductor: { dni: "30111222", fechaNacimiento: "1990-01-01" },
  coberturaDeseada: "terceros",
  vehiculo: { marca: "VW", modelo: "Gol", anio: 2020, patente: "AB123CD" },
};

function post(body: unknown): Request {
  return new Request("https://example.local/cotizar", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

Deno.test("GET responde 405 con envelope ADR-005", async () => {
  const res = await handleCotizar(new Request("https://example.local/cotizar", { method: "GET" }));
  assertEquals(res.status, 405);
  const json = await res.json();
  assertEquals(json, { error: { code: "METODO_NO_PERMITIDO" } });
});

Deno.test("JSON inválido responde 400 BODY_INVALIDO", async () => {
  const res = await handleCotizar(
    new Request("https://example.local/cotizar", {
      method: "POST",
      body: "{",
    })
  );
  assertEquals(res.status, 400);
  assertEquals(await res.json(), { error: { code: "BODY_INVALIDO" } });
});

Deno.test("forma inválida responde 400 SOLICITUD_INVALIDA sin invocar servicio (CA-18)", async () => {
  let llamado = false;
  const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
  const res = await handleCotizar(post({ ramo: "vida" }), { servicio: spy });
  assertEquals(res.status, 400);
  assertEquals(await res.json(), { error: { code: "SOLICITUD_INVALIDA" } });
  assertEquals(llamado, false);
});

Deno.test("automotor válido con puerto inyectado responde 200 y no 501", async () => {
  const plan: CotizacionCanonica = {
    proveedorId: "prov_mercantil_andina",
    prima: 1,
    moneda: "ARS",
    cobertura: "terceros",
    vigenciaDesde: "2026-01-01",
    vigenciaHasta: "2027-01-01",
    estimado: false,
  };
  const res = await handleCotizar(post(solicitudAuto), {
    servicio: { cotizar: () => Promise.resolve([plan]) },
  });
  assertEquals(res.status, 200);
  assertEquals(await res.json(), [plan]);
});

Deno.test("hogar válido con lista vacía inyectada responde 200 []", async () => {
  const solicitudHogar: SolicitudCotizacion = {
    ramo: "hogar",
    conductor: { dni: "30111222", fechaNacimiento: "1990-01-01" },
    coberturaDeseada: "terceros",
    inmueble: { direccion: "Calle 1", tipoPropiedad: "casa" },
  };
  const res = await handleCotizar(post(solicitudHogar), {
    servicio: { cotizar: () => Promise.resolve([]) },
  });
  assertEquals(res.status, 200);
  assertEquals(await res.json(), []);
});

Deno.test("registro Automotor incluye Mercantil y Sancor (ERP-342)", () => {
  const lista = aclsAutomotorPorDefecto({});
  assertEquals(lista.length, 2);
  assertEquals(lista[1].proveedorId, "prov_sancor_seguros");
  assertEquals(lista[0].proveedorId, "prov_mercantil_andina");
});

Deno.test("un solo ServicioCotizacion; cotizar no usa supabase (paso 04)", async () => {
  const servicioSrc = await Deno.readTextFile(new URL("./servicio.ts", import.meta.url));
  const handlerSrc = await Deno.readTextFile(new URL("./handler.ts", import.meta.url));
  assertEquals(servicioSrc.includes("class ServicioCotizacion"), true);
  assertEquals(servicioSrc.includes("ServicioAutomotor"), false);
  assertEquals(servicioSrc.includes("ServicioHogar"), false);
  assertEquals(handlerSrc.includes("ServicioAutomotor"), false);
  assertEquals(handlerSrc.includes("ServicioHogar"), false);
  const cotizar = servicioSrc.slice(
    servicioSrc.indexOf("async cotizar"),
    servicioSrc.indexOf("private async registrarCotizaciones"),
  );
  assertEquals(cotizar.includes("this.supabase"), false);
});

Deno.test("handler no contiene 501 ni NOT_IMPLEMENTED (CA-14)", async () => {
  const handlerSrc = await Deno.readTextFile(new URL("./handler.ts", import.meta.url));
  assertEquals(handlerSrc.includes("501"), false);
  assertEquals(handlerSrc.includes("NOT_IMPLEMENTED"), false);
});

Deno.test("automotor sin vehiculo responde 400 sin invocar servicio", async () => {
  let llamado = false;
  const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
  const { vehiculo: _, ...sinVehiculo } = solicitudAuto;
  const res = await handleCotizar(post(sinVehiculo), { servicio: spy });
  assertEquals(res.status, 400);
  assertEquals(await res.json(), { error: { code: "SOLICITUD_INVALIDA" } });
  assertEquals(llamado, false);
});

Deno.test("propiedad extra responde 400 SOLICITUD_INVALIDA", async () => {
  let llamado = false;
  const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
  const res = await handleCotizar(post({ ...solicitudAuto, extra: true }), { servicio: spy });
  assertEquals(res.status, 400);
  assertEquals(llamado, false);
});

Deno.test("campos opcionales canónicos llegan al servicio", async () => {
  let recibido: SolicitudCotizacion | undefined;
  const conOpcionales = {
    ...solicitudAuto,
    codigoPostal: "7000",
    uso: "particular" as const,
    gnc: false,
    ceroKm: false,
    sumaAsegurada: 1_000_000,
  };
  const res = await handleCotizar(post(conOpcionales), {
    servicio: {
      cotizar: (s) => {
        recibido = s;
        return Promise.resolve([]);
      },
    },
  });
  assertEquals(res.status, 200);
  assertEquals(recibido?.codigoPostal, "7000");
  assertEquals(recibido?.uso, "particular");
  assertEquals(recibido?.gnc, false);
});

Deno.test("handler no hardcodea apidev de Mercantil", async () => {
  const handlerSrc = await Deno.readTextFile(new URL("./handler.ts", import.meta.url));
  assertEquals(handlerSrc.includes("apidev.mercantilandina"), false);
});

Deno.test("index no usa CORS * (CA-28)", async () => {
  const indexSrc = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  assertEquals(indexSrc.includes("access-control-allow-origin: *"), false);
  assertEquals(indexSrc.includes('origen === "*"'), true);
});

Deno.test("localidad e infoauto opcionales llegan al servicio (ERP-327)", async () => {
  let recibida: SolicitudCotizacion | undefined;
  const res = await handleCotizar(
    post({
      ...solicitudAuto,
      codigoPostal: "7000",
      localidad: "Tandil",
      vehiculo: { ...solicitudAuto.vehiculo, infoauto: 170499 },
    }),
    { servicio: { cotizar: (s) => { recibida = s; return Promise.resolve([]); } } },
  );
  assertEquals(res.status, 200);
  assertEquals(recibida?.localidad, "Tandil");
  assertEquals(recibida?.vehiculo?.infoauto, 170499);
});

Deno.test("localidad e infoauto inválidos responden 400 sin invocar servicio", async () => {
  const invalidos: unknown[] = [
    { localidad: "" },
    { localidad: "   " },
    { localidad: 7000 },
    { localidad: "x".repeat(101) },
    { vehiculo: { ...solicitudAuto.vehiculo, infoauto: "170499" } },
    { vehiculo: { ...solicitudAuto.vehiculo, infoauto: 0 } },
    { vehiculo: { ...solicitudAuto.vehiculo, infoauto: 1.5 } },
  ];
  for (const extra of invalidos) {
    let llamado = false;
    const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
    const res = await handleCotizar(post({ ...solicitudAuto, ...(extra as object) }), { servicio: spy });
    assertEquals(res.status, 400);
    assertEquals(await res.json(), { error: { code: "SOLICITUD_INVALIDA" } });
    assertEquals(llamado, false);
  }
});

Deno.test("Automotor comparte 25 segundos entre ambos proveedores (ADR-018)", () => {
  const orq = orquestadorAutomotor({});
  assertEquals(orq.tiempoEsperaMs, TIEMPO_ESPERA_AUTOMOTOR_MS);
  assertEquals(TIEMPO_ESPERA_AUTOMOTOR_MS, 25_000);
  assertEquals(orq.proveedores.length, 2);
});

// ERP-330: el formulario del front no tiene fecha de nacimiento ni cobertura, y el ACL de Mercantil
// no los usa (ERP-241 SUP-8, PA-5). En automotor son opcionales; en hogar siguen siendo obligatorios.
Deno.test("automotor sin conductor ni coberturaDeseada responde 200 y llega al servicio (ERP-330)", async () => {
  let recibida: SolicitudCotizacion | undefined;
  const { conductor: _c, coberturaDeseada: _d, ...minima } = solicitudAuto;
  const res = await handleCotizar(post(minima), {
    servicio: { cotizar: (s) => { recibida = s; return Promise.resolve([]); } },
  });
  assertEquals(res.status, 200);
  assertEquals(recibida?.vehiculo?.patente, "AB123CD");
  assertEquals(recibida?.conductor, undefined);
  assertEquals(recibida?.coberturaDeseada, undefined);
});

Deno.test("automotor con conductor o coberturaDeseada inválidos sigue respondiendo 400 (ERP-330)", async () => {
  const invalidos: Record<string, unknown>[] = [
    { conductor: { dni: "123456" } },
    { conductor: { dni: "123456789" } },
    { conductor: { dni: "1234567a" } },
    { conductor: { dni: "30111222", fechaNacimiento: null } },
    { conductor: { dni: "30111222", id_productor: "otro" } },
    { conductor: { dni: 30111222, fechaNacimiento: "1990-01-01" } },
    { conductor: null },
    { coberturaDeseada: "premium" },
    { coberturaDeseada: "TERCEROS" },
    { coberturaDeseada: null },
  ];
  const { conductor: _c, coberturaDeseada: _d, ...minima } = solicitudAuto;
  for (const extra of invalidos) {
    let llamado = false;
    const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
    const res = await handleCotizar(post({ ...minima, ...extra }), { servicio: spy });
    assertEquals(res.status, 400);
    assertEquals(await res.json(), { error: { code: "SOLICITUD_INVALIDA" } });
    assertEquals(llamado, false);
  }
});

Deno.test("hogar sin conductor o sin coberturaDeseada sigue respondiendo 400 (ERP-330)", async () => {
  const hogar = {
    ramo: "hogar",
    conductor: { dni: "30111222", fechaNacimiento: "1990-01-01" },
    coberturaDeseada: "terceros",
    inmueble: { direccion: "Calle 1", tipoPropiedad: "casa" },
  };
  const { conductor: _c, ...sinConductor } = hogar;
  const { coberturaDeseada: _d, ...sinCobertura } = hogar;
  for (const body of [sinConductor, sinCobertura, { ...hogar, conductor: { dni: "30111222" } }]) {
    let llamado = false;
    const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
    const res = await handleCotizar(post(body), { servicio: spy });
    assertEquals(res.status, 400);
    assertEquals(llamado, false);
  }
});

Deno.test("automotor con los campos que manda el front (sin conductor ni cobertura) llega completo (ERP-330)", async () => {
  let recibida: SolicitudCotizacion | undefined;
  const res = await handleCotizar(
    post({
      ramo: "automotor",
      vehiculo: { marca: "Chevrolet", modelo: "Onix 1.2 LT", anio: 2021, patente: "AB123CD" },
      codigoPostal: "7000",
      localidad: "Tandil",
      uso: "particular",
      gnc: false,
      ceroKm: false,
      sumaAsegurada: 18_400_000,
    }),
    { servicio: { cotizar: (s) => { recibida = s; return Promise.resolve([]); } } },
  );
  assertEquals(res.status, 200);
  assertEquals(recibida?.sumaAsegurada, 18_400_000);
  assertEquals(recibida?.localidad, "Tandil");
});

// ERP-300: autenticación del PAS (ADR-006).

function autenticadorDe(
  resultado: Awaited<ReturnType<typeof autenticadorQueDejaPasar.autenticar>> | {
    ok: false;
    status: 401 | 403 | 503;
    code: "NO_AUTENTICADO" | "SIN_PERMISO" | "AUTENTICACION_NO_DISPONIBLE";
  },
) {
  const llamadas: Request[] = [];
  return {
    llamadas,
    autenticar: (req: Request) => {
      llamadas.push(req);
      return Promise.resolve(resultado);
    },
  };
}

Deno.test("sin token responde 401 NO_AUTENTICADO con www-authenticate y no invoca el servicio (ERP-300)", async () => {
  let llamado = false;
  const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
  const autenticador = autenticadorDe({ ok: false, status: 401, code: "NO_AUTENTICADO" });

  const res = await handleCotizarSinAutenticador(post(solicitudAuto), { servicio: spy, autenticador });

  assertEquals(res.status, 401);
  assertEquals(res.headers.get("www-authenticate"), "Bearer");
  assertEquals(await res.json(), { error: { code: "NO_AUTENTICADO" } });
  assertEquals(llamado, false);
});

Deno.test("usuario sin permiso responde 403 SIN_PERMISO y no invoca el servicio (ERP-300)", async () => {
  let llamado = false;
  const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
  const autenticador = autenticadorDe({ ok: false, status: 403, code: "SIN_PERMISO" });

  const res = await handleCotizarSinAutenticador(post(solicitudAuto), { servicio: spy, autenticador });

  assertEquals(res.status, 403);
  assertEquals(res.headers.get("www-authenticate"), null);
  assertEquals(await res.json(), { error: { code: "SIN_PERMISO" } });
  assertEquals(llamado, false);
});

Deno.test("si la autenticación no está disponible responde 503 y no invoca el servicio (ERP-300)", async () => {
  let llamado = false;
  const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
  const autenticador = autenticadorDe({ ok: false, status: 503, code: "AUTENTICACION_NO_DISPONIBLE" });

  const res = await handleCotizarSinAutenticador(post(solicitudAuto), { servicio: spy, autenticador });

  assertEquals(res.status, 503);
  assertEquals(await res.json(), { error: { code: "AUTENTICACION_NO_DISPONIBLE" } });
  assertEquals(llamado, false);
});

Deno.test("la autenticación va antes de validar el cuerpo: sin token, un cuerpo inválido responde 401 (ERP-300)", async () => {
  const autenticador = autenticadorDe({ ok: false, status: 401, code: "NO_AUTENTICADO" });

  const res = await handleCotizarSinAutenticador(post({ ramo: "vida" }), { autenticador });
  assertEquals(res.status, 401);

  const sinJson = await handleCotizarSinAutenticador(
    new Request("https://example.local/cotizar", { method: "POST", body: "{" }),
    { autenticador },
  );
  assertEquals(sinJson.status, 401);
});

Deno.test("con un PAS válido cotiza y responde 200 (ERP-300)", async () => {
  const cotizaciones: CotizacionCanonica[] = [];
  const spy = { cotizar: () => Promise.resolve(cotizaciones) };
  const autenticador = autenticadorDe({ ok: true, usuarioId: "u-pas" });

  const res = await handleCotizarSinAutenticador(post(solicitudAuto), { servicio: spy, autenticador });

  assertEquals(res.status, 200);
  assertEquals(autenticador.llamadas.length, 1);
});

Deno.test("el autenticador recibe el request original con su Authorization (ERP-300)", async () => {
  const autenticador = autenticadorDe({ ok: true, usuarioId: "u-pas" });
  const req = new Request("https://example.local/cotizar", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer jwt-x" },
    body: JSON.stringify(solicitudAuto),
  });

  await handleCotizarSinAutenticador(req, { servicio: { cotizar: () => Promise.resolve([]) }, autenticador });

  assertEquals(autenticador.llamadas[0].headers.get("authorization"), "Bearer jwt-x");
});

Deno.test("GET sigue respondiendo 405 sin consultar la autenticación (ERP-300)", async () => {
  const autenticador = autenticadorDe({ ok: false, status: 401, code: "NO_AUTENTICADO" });
  const res = await handleCotizarSinAutenticador(
    new Request("https://example.local/cotizar", { method: "GET" }),
    { autenticador },
  );
  assertEquals(res.status, 405);
  assertEquals(autenticador.llamadas.length, 0);
});

Deno.test("sin SUPABASE_URL ni SUPABASE_ANON_KEY el handler no deja pasar: 503 (ERP-300)", async () => {
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  Deno.env.delete("SUPABASE_URL");
  Deno.env.delete("SUPABASE_ANON_KEY");
  try {
    let llamado = false;
    const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
    const res = await handleCotizarSinAutenticador(post(solicitudAuto), { servicio: spy });
    assertEquals(res.status, 503);
    assertEquals(await res.json(), { error: { code: "AUTENTICACION_NO_DISPONIBLE" } });
    assertEquals(llamado, false);
  } finally {
    if (url !== undefined) Deno.env.set("SUPABASE_URL", url);
    if (anon !== undefined) Deno.env.set("SUPABASE_ANON_KEY", anon);
  }
});

// ERP-333 (T-7, CA-12): con infoauto, marca y modelo son opcionales; sin infoauto siguen siendo obligatorios.

Deno.test("vehiculo con infoauto sin marca ni modelo responde 200 y llega al servicio (ERP-333)", async () => {
  let recibida: SolicitudCotizacion | undefined;
  const res = await handleCotizar(
    post({
      ramo: "automotor",
      vehiculo: { infoauto: 170499, anio: 2021, patente: "AB123CD" },
      codigoPostal: "7000",
      localidad: "Tandil",
    }),
    { servicio: { cotizar: (s) => { recibida = s; return Promise.resolve([]); } } },
  );
  assertEquals(res.status, 200);
  assertEquals(recibida?.vehiculo?.infoauto, 170499);
  assertEquals(recibida?.vehiculo?.anio, 2021);
  assertEquals(recibida?.vehiculo?.patente, "AB123CD");
  assertEquals(recibida?.vehiculo?.marca, undefined);
  assertEquals(recibida?.vehiculo?.modelo, undefined);
});

Deno.test("vehiculo con infoauto y marca y/o modelo string responde 200 por compatibilidad (ERP-333)", async () => {
  const vehiculos = [
    { infoauto: 170499, anio: 2021, patente: "AB123CD", marca: "Chevrolet" },
    { infoauto: 170499, anio: 2021, patente: "AB123CD", modelo: "Onix 1.2 LT" },
    { infoauto: 170499, anio: 2021, patente: "AB123CD", marca: "Chevrolet", modelo: "Onix 1.2 LT" },
  ];
  for (const vehiculo of vehiculos) {
    let recibida: SolicitudCotizacion | undefined;
    const res = await handleCotizar(
      post({ ramo: "automotor", vehiculo }),
      { servicio: { cotizar: (s) => { recibida = s; return Promise.resolve([]); } } },
    );
    assertEquals(res.status, 200);
    assertEquals(recibida?.vehiculo, vehiculo);
  }
});

Deno.test("vehiculo con infoauto y marca o modelo no string responde 400 sin invocar servicio (ERP-333)", async () => {
  const vehiculos = [
    { infoauto: 170499, anio: 2021, patente: "AB123CD", marca: 123 },
    { infoauto: 170499, anio: 2021, patente: "AB123CD", marca: null },
    { infoauto: 170499, anio: 2021, patente: "AB123CD", modelo: 456 },
    { infoauto: 170499, anio: 2021, patente: "AB123CD", modelo: null },
  ];
  for (const vehiculo of vehiculos) {
    let llamado = false;
    const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
    const res = await handleCotizar(post({ ramo: "automotor", vehiculo }), { servicio: spy });
    assertEquals(res.status, 400);
    assertEquals(await res.json(), { error: { code: "SOLICITUD_INVALIDA" } });
    assertEquals(llamado, false);
  }
});

Deno.test("vehiculo sin infoauto y sin marca o modelo responde 400 sin invocar servicio (ERP-333)", async () => {
  const vehiculos = [
    { modelo: "Gol", anio: 2020, patente: "AB123CD" },
    { marca: "VW", anio: 2020, patente: "AB123CD" },
    { anio: 2020, patente: "AB123CD" },
  ];
  for (const vehiculo of vehiculos) {
    let llamado = false;
    const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
    const res = await handleCotizar(post({ ramo: "automotor", vehiculo }), { servicio: spy });
    assertEquals(res.status, 400);
    assertEquals(await res.json(), { error: { code: "SOLICITUD_INVALIDA" } });
    assertEquals(llamado, false);
  }
});

Deno.test("vehiculo con infoauto sin anio o sin patente responde 400 sin invocar servicio (ERP-333)", async () => {
  const vehiculos = [
    { infoauto: 170499, patente: "AB123CD" },
    { infoauto: 170499, anio: 2021 },
    { infoauto: null, anio: 2021, patente: "AB123CD" },
    { infoauto: -1, anio: 2021, patente: "AB123CD" },
  ];
  for (const vehiculo of vehiculos) {
    let llamado = false;
    const spy = { cotizar: () => { llamado = true; return Promise.resolve([]); } };
    const res = await handleCotizar(post({ ramo: "automotor", vehiculo }), { servicio: spy });
    assertEquals(res.status, 400);
    assertEquals(await res.json(), { error: { code: "SOLICITUD_INVALIDA" } });
    assertEquals(llamado, false);
  }
});

Deno.test("ERP-342: Automotor acepta DNI de 7 u 8 dígitos sin fecha", async () => {
  for (const dni of ["1234567", "12345678"]) {
    let recibido: SolicitudCotizacion | undefined;
    const respuesta = await handleCotizar(post({ ...solicitudAuto, conductor: { dni } }), {
      servicio: { cotizar: (datos) => { recibido = datos; return Promise.resolve([]); } },
    });
    assertEquals(respuesta.status, 200);
    assertEquals(recibido?.conductor, { dni });
  }
});
