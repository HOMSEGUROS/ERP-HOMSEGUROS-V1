import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleVehiculos } from "./handler.ts";
import type { Autenticador, ResultadoAutenticacion } from "../_shared/auth.ts";
import { AppError } from "../_shared/types.ts";
import type { CatalogoPuerto, ResultadoBusqueda } from "./servicio.ts";

const HOY = () => new Date("2026-12-13T12:00:00Z");
const URL_BASE = "https://x.supabase.co/functions/v1/vehiculos/buscar";

const PAS_OK: Autenticador = { autenticar: () => Promise.resolve({ ok: true, usuarioId: "u1" }) };

function autenticadorCon(r: ResultadoAutenticacion): Autenticador {
  return { autenticar: () => Promise.resolve(r) };
}

function catalogoFalso(comportamiento: (q: string, anio: number, s: AbortSignal) => Promise<ResultadoBusqueda>) {
  const llamadas: Array<{ q: string; anio: number }> = [];
  const noEsperado = () => Promise.reject(new Error("no se esperaba esta operación"));
  const catalogo: CatalogoPuerto = {
    buscar: (q, anio, s) => {
      llamadas.push({ q, anio });
      return comportamiento(q, anio, s);
    },
    marcas: noEsperado,
    modelos: noEsperado,
    versiones: noEsperado,
    valor: noEsperado,
  };
  return { catalogo, llamadas };
}

const RESULTADO: ResultadoBusqueda = {
  resultados: [{ infoauto: 20512, nombre: "FIAT PALIO 1.4 FIRE ELX" }],
  total: 1,
};

function pedir(query: string, init: RequestInit = {}) {
  return new Request(`${URL_BASE}${query}`, { method: "GET", headers: { authorization: "Bearer jwt" }, ...init });
}

Deno.test("200 con resultados: el texto llega normalizado al catálogo (CA-1, CA-2)", async () => {
  const { catalogo, llamadas } = catalogoFalso(() => Promise.resolve(RESULTADO));
  const res = await handleVehiculos(pedir("?q=Citro%C3%ABn%20C3&anio=2007"), { catalogo, autenticador: PAS_OK, hoy: HOY });
  assertEquals(res.status, 200);
  assertEquals(res.headers.get("content-type"), "application/json");
  assertEquals(await res.json(), RESULTADO);
  assertEquals(llamadas, [{ q: "Citroen C3", anio: 2007 }]);
});

Deno.test("200 con lista vacía no es un error", async () => {
  const { catalogo } = catalogoFalso(() => Promise.resolve({ resultados: [], total: 0 }));
  const res = await handleVehiculos(pedir("?q=zzz&anio=2007"), { catalogo, autenticador: PAS_OK, hoy: HOY });
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { resultados: [], total: 0 });
});

Deno.test("la ruta funciona también sin el prefijo /functions/v1", async () => {
  const { catalogo } = catalogoFalso(() => Promise.resolve(RESULTADO));
  const req = new Request("https://x/vehiculos/buscar?q=palio&anio=2007", {
    headers: { authorization: "Bearer jwt" },
  });
  assertEquals((await handleVehiculos(req, { catalogo, autenticador: PAS_OK, hoy: HOY })).status, 200);
});

Deno.test("ruta desconocida: 404 sin autenticar ni consultar", async () => {
  let autenticado = false;
  const autenticador: Autenticador = { autenticar: () => { autenticado = true; return PAS_OK.autenticar(new Request("https://x")); } };
  const res = await handleVehiculos(new Request("https://x/functions/v1/vehiculos/otra"), { autenticador });
  assertEquals(res.status, 404);
  assertEquals((await res.json()).error.code, "RUTA_NO_ENCONTRADA");
  assertEquals(autenticado, false);
});

for (const metodo of ["POST", "PUT", "DELETE", "PATCH"]) {
  Deno.test(`${metodo} responde 405 con Allow: GET (CA-13)`, async () => {
    const { catalogo, llamadas } = catalogoFalso(() => Promise.resolve(RESULTADO));
    const res = await handleVehiculos(pedir("?q=palio&anio=2007", { method: metodo, body: metodo === "DELETE" ? undefined : "{}" }), {
      catalogo,
      autenticador: PAS_OK,
      hoy: HOY,
    });
    assertEquals(res.status, 405);
    assertEquals(res.headers.get("allow"), "GET");
    assertEquals((await res.json()).error.code, "METODO_NO_PERMITIDO");
    assertEquals(llamadas.length, 0);
  });
}

Deno.test("sin token: 401 con www-authenticate y no toca Mercantil (CA-13)", async () => {
  const { catalogo, llamadas } = catalogoFalso(() => Promise.resolve(RESULTADO));
  const autenticador = autenticadorCon({ ok: false, status: 401, code: "NO_AUTENTICADO" });
  const res = await handleVehiculos(pedir("?q=palio&anio=2007"), { catalogo, autenticador, hoy: HOY });
  assertEquals(res.status, 401);
  assertEquals(res.headers.get("www-authenticate"), "Bearer");
  assertEquals((await res.json()).error.code, "NO_AUTENTICADO");
  assertEquals(llamadas.length, 0);
});

Deno.test("sin rol pas activo: 403 y no toca Mercantil (CA-13)", async () => {
  const { catalogo, llamadas } = catalogoFalso(() => Promise.resolve(RESULTADO));
  const autenticador = autenticadorCon({ ok: false, status: 403, code: "SIN_PERMISO" });
  const res = await handleVehiculos(pedir("?q=palio&anio=2007"), { catalogo, autenticador, hoy: HOY });
  assertEquals(res.status, 403);
  assertEquals(res.headers.get("www-authenticate"), null);
  assertEquals((await res.json()).error.code, "SIN_PERMISO");
  assertEquals(llamadas.length, 0);
});

Deno.test("Supabase Auth caído: 503 y no deja pasar", async () => {
  const { catalogo, llamadas } = catalogoFalso(() => Promise.resolve(RESULTADO));
  const autenticador = autenticadorCon({ ok: false, status: 503, code: "AUTENTICACION_NO_DISPONIBLE" });
  const res = await handleVehiculos(pedir("?q=palio&anio=2007"), { catalogo, autenticador, hoy: HOY });
  assertEquals(res.status, 503);
  assertEquals(llamadas.length, 0);
});

Deno.test("sin SUPABASE_URL ni SUPABASE_ANON_KEY no deja pasar: 503", async () => {
  const guardado = ["SUPABASE_URL", "SUPABASE_ANON_KEY"].map((k) => [k, Deno.env.get(k)] as const);
  for (const [k] of guardado) Deno.env.delete(k);
  try {
    const { catalogo, llamadas } = catalogoFalso(() => Promise.resolve(RESULTADO));
    const res = await handleVehiculos(pedir("?q=palio&anio=2007"), { catalogo, hoy: HOY });
    assertEquals(res.status, 503);
    assertEquals(llamadas.length, 0);
  } finally {
    for (const [k, v] of guardado) if (v !== undefined) Deno.env.set(k, v);
  }
});

const INVALIDOS: Array<[string, string]> = [
  ["falta q", "?anio=2007"],
  ["falta anio (CA-13)", "?q=palio"],
  ["q con más de 30 caracteres (CA-13)", `?q=${"a".repeat(31)}&anio=2007`],
  ["q de una sola letra (CA-4)", "?q=a&anio=2007"],
  ["q de solo signos", "?q=-.-&anio=2007"],
  ["anio con letras", "?q=palio&anio=20x7"],
  ["anio de 2 números", "?q=palio&anio=07"],
  ["anio anterior a 1980", "?q=palio&anio=1979"],
  ["anio dos años adelante", "?q=palio&anio=2028"],
  ["anio decimal", "?q=palio&anio=2007.5"],
];

for (const [nombre, query] of INVALIDOS) {
  Deno.test(`400 SOLICITUD_INVALIDA: ${nombre}, sin consultar a Mercantil`, async () => {
    const { catalogo, llamadas } = catalogoFalso(() => Promise.resolve(RESULTADO));
    const res = await handleVehiculos(pedir(query), { catalogo, autenticador: PAS_OK, hoy: HOY });
    assertEquals(res.status, 400);
    assertEquals(await res.json(), { error: { code: "SOLICITUD_INVALIDA" } });
    assertEquals(llamadas.length, 0);
  });
}

Deno.test("q de 30 caracteres con tilde y guion entra tras normalizar", async () => {
  const { catalogo, llamadas } = catalogoFalso(() => Promise.resolve(RESULTADO));
  const q = encodeURIComponent("Mercedes-Benz Sprinters Furgón");
  const res = await handleVehiculos(pedir(`?q=${q}&anio=2007`), { catalogo, autenticador: PAS_OK, hoy: HOY });
  assertEquals(res.status, 200);
  assertEquals(llamadas[0].q, "Mercedes Benz Sprinters Furgon");
});

const FALLOS: Array<[string, AppError, number, string]> = [
  ["Mercantil caído", new AppError("HTTP 500", "HTTP_PROVEEDOR", 500), 502, "PROVEEDOR_NO_DISPONIBLE"],
  ["Mercantil rechaza con 400", new AppError("HTTP 400", "HTTP_PROVEEDOR", 400), 502, "PROVEEDOR_NO_DISPONIBLE"],
  ["circuito abierto", new AppError("abierto", "CIRCUITO_ABIERTO"), 502, "PROVEEDOR_NO_DISPONIBLE"],
  ["configuración incompleta", new AppError("config", "CONFIG_PROVEEDOR"), 502, "PROVEEDOR_NO_DISPONIBLE"],
  ["token ausente", new AppError("token ausente", "TOKEN_PROVEEDOR"), 502, "PROVEEDOR_NO_DISPONIBLE"],
  ["petición abortada", new AppError("abortada", "ABORTED"), 504, "TIEMPO_AGOTADO"],
];

for (const [nombre, error, status, code] of FALLOS) {
  Deno.test(`${nombre}: ${status} ${code} sin detalles internos (CA-8)`, async () => {
    const { catalogo } = catalogoFalso(() => Promise.reject(error));
    const res = await handleVehiculos(pedir("?q=palio&anio=2007"), { catalogo, autenticador: PAS_OK, hoy: HOY });
    assertEquals(res.status, status);
    assertEquals(await res.json(), { error: { code } });
  });
}

Deno.test("un error inesperado también es 502 y no filtra el mensaje", async () => {
  const { catalogo } = catalogoFalso(() => Promise.reject(new Error("secreto interno")));
  const res = await handleVehiculos(pedir("?q=palio&anio=2007"), { catalogo, autenticador: PAS_OK, hoy: HOY });
  assertEquals(res.status, 502);
  assertEquals(JSON.stringify(await res.json()).includes("secreto"), false);
});

Deno.test("si Mercantil no responde a tiempo aborta la consulta y responde 504", async () => {
  let abortado = false;
  const { catalogo } = catalogoFalso((_q, _a, signal) =>
    new Promise((_res, rej) => {
      signal.addEventListener("abort", () => {
        abortado = true;
        rej(new AppError("abortada", "ABORTED"));
      });
    })
  );
  const res = await handleVehiculos(pedir("?q=palio&anio=2007"), {
    catalogo,
    autenticador: PAS_OK,
    hoy: HOY,
    tiempoEsperaBusquedaMs: 20,
  });
  assertEquals(res.status, 504);
  assertEquals((await res.json()).error.code, "TIEMPO_AGOTADO");
  assertEquals(abortado, true);
});

Deno.test("el handler no hardcodea apidev ni usa CORS *", async () => {
  const fuente = await Deno.readTextFile(new URL("./handler.ts", import.meta.url));
  assertEquals(/apidev/i.test(fuente), false);
  assertEquals(fuente.includes('"*"'), false);
  const index = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  assertEquals(index.includes("access-control-allow-origin\": \"*\""), false);
});
