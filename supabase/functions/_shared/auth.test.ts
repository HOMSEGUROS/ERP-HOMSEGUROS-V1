// ERP-300: autenticación del PAS en POST /cotizar (ADR-006). Sin red: `fetch` simulado.

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { AutenticadorSupabase } from "./auth.ts";

const URL_BASE = "http://127.0.0.1:54321";
const ANON = "anon-key-de-prueba";
const TOKEN = "jwt-del-pas";
const ID = "5b8e3f0a-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

interface Llamada {
  url: string;
  headers: Headers;
}

type Respuesta = Response | Error;

function pedido(authorization?: string): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (authorization !== undefined) headers.set("authorization", authorization);
  return new Request("http://hub.local/cotizar", { method: "POST", headers, body: "{}" });
}

function json(status: number, cuerpo: unknown): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json" },
  });
}

// Devuelve el autenticador y la lista de llamadas hechas, en orden.
function armar(respuestas: Respuesta[]) {
  const llamadas: Llamada[] = [];
  const fetchImpl = ((entrada: string | URL | Request, init?: RequestInit) => {
    llamadas.push({ url: String(entrada), headers: new Headers(init?.headers) });
    const siguiente = respuestas.shift();
    if (siguiente === undefined) throw new Error("llamada no esperada");
    return siguiente instanceof Error ? Promise.reject(siguiente) : Promise.resolve(siguiente);
  }) as typeof fetch;
  const autenticador = new AutenticadorSupabase({
    url: URL_BASE,
    anonKey: ANON,
    fetchImpl,
    tiempoEsperaMs: 50,
  });
  return { autenticador, llamadas };
}

const usuarioValido = () => json(200, { id: ID, role: "authenticated" });
const filaPas = () => json(200, [{ rol: "pas", estado: "activo" }]);

Deno.test("PAS activo con token válido: ok con su id", async () => {
  const { autenticador } = armar([usuarioValido(), filaPas()]);
  assertEquals(await autenticador.autenticar(pedido(`Bearer ${TOKEN}`)), { ok: true, usuarioId: ID });
});

Deno.test("acepta el esquema Bearer sin distinguir mayúsculas", async () => {
  const { autenticador } = armar([usuarioValido(), filaPas()]);
  assertEquals((await autenticador.autenticar(pedido(`bearer ${TOKEN}`))).ok, true);
});

for (
  const [nombre, valor] of [
    ["sin header", undefined],
    ["header vacío", ""],
    ["esquema distinto", `Basic ${TOKEN}`],
    ["Bearer sin token", "Bearer"],
    ["Bearer con token vacío", "Bearer   "],
    ["token seguido de texto", `Bearer ${TOKEN} extra`],
    ["token sin esquema", TOKEN],
  ] as const
) {
  Deno.test(`401 NO_AUTENTICADO sin llamar a Supabase: ${nombre}`, async () => {
    const { autenticador, llamadas } = armar([]);
    assertEquals(await autenticador.autenticar(pedido(valor)), {
      ok: false,
      status: 401,
      code: "NO_AUTENTICADO",
    });
    assertEquals(llamadas.length, 0);
  });
}

Deno.test("Supabase Auth rechaza el token (401): 401 y no consulta el rol", async () => {
  const { autenticador, llamadas } = armar([json(401, { msg: "invalid JWT" })]);
  assertEquals(await autenticador.autenticar(pedido(`Bearer ${TOKEN}`)), {
    ok: false,
    status: 401,
    code: "NO_AUTENTICADO",
  });
  assertEquals(llamadas.length, 1);
});

Deno.test("la anon key (sin usuario) no pasa: Supabase Auth responde 403", async () => {
  const { autenticador } = armar([json(403, { msg: "missing sub claim" })]);
  assertEquals(await autenticador.autenticar(pedido(`Bearer ${ANON}`)), {
    ok: false,
    status: 401,
    code: "NO_AUTENTICADO",
  });
});

Deno.test("Supabase Auth cae (500): 503, no deja pasar", async () => {
  const { autenticador } = armar([json(500, {})]);
  assertEquals(await autenticador.autenticar(pedido(`Bearer ${TOKEN}`)), {
    ok: false,
    status: 503,
    code: "AUTENTICACION_NO_DISPONIBLE",
  });
});

Deno.test("sin red hacia Supabase Auth: 503", async () => {
  const { autenticador } = armar([new TypeError("fetch failed")]);
  const r = await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));
  assertEquals(r, { ok: false, status: 503, code: "AUTENTICACION_NO_DISPONIBLE" });
});

Deno.test("Supabase Auth no responde a tiempo: 503", async () => {
  const llamadas: string[] = [];
  const fetchImpl = ((_url: string, init?: RequestInit) => {
    llamadas.push("x");
    return new Promise((_ok, rechazar) => {
      init?.signal?.addEventListener("abort", () => rechazar(init.signal?.reason));
    });
  }) as unknown as typeof fetch;
  const autenticador = new AutenticadorSupabase({
    url: URL_BASE,
    anonKey: ANON,
    fetchImpl,
    tiempoEsperaMs: 20,
  });
  const r = await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));
  assertEquals(r, { ok: false, status: 503, code: "AUTENTICACION_NO_DISPONIBLE" });
  assertEquals(llamadas.length, 1);
});

Deno.test("respuesta 200 de Supabase Auth sin id de usuario: 503", async () => {
  const { autenticador } = armar([json(200, { role: "authenticated" })]);
  const r = await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));
  assertEquals(r.ok === false && r.status, 503);
});

Deno.test("respuesta 200 que no es JSON: 503", async () => {
  const { autenticador } = armar([new Response("<html>", { status: 200 })]);
  const r = await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));
  assertEquals(r.ok === false && r.status, 503);
});

for (
  const [nombre, fila] of [
    ["directivo", { rol: "directivo", estado: "activo" }],
    ["administrativo", { rol: "administrativo", estado: "activo" }],
    ["PAS suspendido", { rol: "pas", estado: "suspendido" }],
    ["rol desconocido", { rol: "otro", estado: "activo" }],
  ] as const
) {
  Deno.test(`403 SIN_PERMISO: ${nombre}`, async () => {
    const { autenticador } = armar([usuarioValido(), json(200, [fila])]);
    assertEquals(await autenticador.autenticar(pedido(`Bearer ${TOKEN}`)), {
      ok: false,
      status: 403,
      code: "SIN_PERMISO",
    });
  });
}

Deno.test("403 SIN_PERMISO: usuario autenticado sin fila en la tabla usuario", async () => {
  const { autenticador } = armar([usuarioValido(), json(200, [])]);
  const r = await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));
  assertEquals(r, { ok: false, status: 403, code: "SIN_PERMISO" });
});

Deno.test("403 SIN_PERMISO: más de una fila no se interpreta como permiso", async () => {
  const { autenticador } = armar([
    usuarioValido(),
    json(200, [{ rol: "pas", estado: "activo" }, { rol: "pas", estado: "activo" }]),
  ]);
  const r = await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));
  assertEquals(r, { ok: false, status: 403, code: "SIN_PERMISO" });
});

Deno.test("la consulta del rol falla (500): 503, no deja pasar", async () => {
  const { autenticador } = armar([usuarioValido(), json(500, {})]);
  const r = await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));
  assertEquals(r, { ok: false, status: 503, code: "AUTENTICACION_NO_DISPONIBLE" });
});

Deno.test("la consulta del rol sin red: 503", async () => {
  const { autenticador } = armar([usuarioValido(), new TypeError("fetch failed")]);
  const r = await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));
  assertEquals(r.ok === false && r.status, 503);
});

Deno.test("la fila de usuario con forma inesperada no deja pasar", async () => {
  const { autenticador } = armar([usuarioValido(), json(200, { rol: "pas", estado: "activo" })]);
  const r = await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));
  assertEquals(r.ok, false);
});

Deno.test("las dos llamadas llevan la apikey y el token del PAS, y piden solo su fila", async () => {
  const { autenticador, llamadas } = armar([usuarioValido(), filaPas()]);
  await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));

  assertEquals(llamadas.length, 2);
  assertEquals(llamadas[0].url, `${URL_BASE}/auth/v1/user`);
  assertEquals(llamadas[1].url, `${URL_BASE}/rest/v1/usuario?select=rol,estado&id=eq.${ID}`);
  for (const l of llamadas) {
    assertEquals(l.headers.get("apikey"), ANON);
    assertEquals(l.headers.get("authorization"), `Bearer ${TOKEN}`);
  }
});

Deno.test("la URL base con barra final no duplica la barra", async () => {
  const llamadas: string[] = [];
  const respuestas = [usuarioValido(), filaPas()];
  const fetchImpl = ((u: string) => {
    llamadas.push(String(u));
    return Promise.resolve(respuestas.shift()!);
  }) as unknown as typeof fetch;
  const autenticador = new AutenticadorSupabase({ url: `${URL_BASE}/`, anonKey: ANON, fetchImpl });
  await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));
  assertEquals(llamadas[0], `${URL_BASE}/auth/v1/user`);
});

Deno.test("un id con caracteres de filtro se codifica y no altera la consulta", async () => {
  const { autenticador, llamadas } = armar([json(200, { id: "x&rol=eq.pas" }), filaPas()]);
  await autenticador.autenticar(pedido(`Bearer ${TOKEN}`));
  assertEquals(
    llamadas[1].url,
    `${URL_BASE}/rest/v1/usuario?select=rol,estado&id=eq.x%26rol%3Deq.pas`,
  );
});
