// Rutas de catálogo y valor de vehiculos — ERP-333 (T-5 y T-6). Sin red: catálogo falso.

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleVehiculos } from "./handler.ts";
import type { Autenticador } from "../_shared/auth.ts";
import { AppError } from "../_shared/types.ts";
import type { CatalogoPuerto, Marca, VersionVehiculo } from "./servicio.ts";

const HOY = () => new Date("2026-12-13T12:00:00Z");
const BASE = "https://x.supabase.co/functions/v1/vehiculos";
const PAS_OK: Autenticador = { autenticar: () => Promise.resolve({ ok: true, usuarioId: "u1" }) };

interface Llamada {
  op: string;
  args: unknown[];
}

function catalogoFalso(respuestas: Partial<Record<keyof CatalogoPuerto, unknown>>) {
  const llamadas: Llamada[] = [];
  const op = (nombre: keyof CatalogoPuerto) =>
    (...args: unknown[]) => {
      const sinSignal = args.filter((a) => !(a instanceof AbortSignal));
      llamadas.push({ op: nombre, args: sinSignal });
      const r = respuestas[nombre];
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    };
  const catalogo = {
    buscar: op("buscar"),
    marcas: op("marcas"),
    modelos: op("modelos"),
    versiones: op("versiones"),
    valor: op("valor"),
  } as unknown as CatalogoPuerto;
  return { catalogo, llamadas };
}

function pedir(ruta: string, init: RequestInit = {}) {
  return new Request(`${BASE}/${ruta}`, { headers: { authorization: "Bearer jwt" }, ...init });
}

const MARCAS: Marca[] = [{ codigo: 12, nombre: "CHEVROLET" }, { codigo: 18, nombre: "FORD" }];
const VERSIONES: VersionVehiculo[] = [
  { infoauto: 120606, nombre: "ONIX 1.0T LTZ L/21" },
  { infoauto: 120605, nombre: "ONIX 1.0T PLUS LTZ AT L/21" },
];

Deno.test("GET /marcas: 200 { marcas } sin pedir parámetros", async () => {
  const { catalogo, llamadas } = catalogoFalso({ marcas: MARCAS });
  const res = await handleVehiculos(pedir("marcas"), { catalogo, autenticador: PAS_OK, hoy: HOY });
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { marcas: MARCAS });
  assertEquals(llamadas, [{ op: "marcas", args: [] }]);
});

Deno.test("GET /modelos: 200 { modelos } con marca y año numéricos", async () => {
  const modelos = ["CAMARO SS                     L|17", "ONIX", "SPIN"];
  const { catalogo, llamadas } = catalogoFalso({ modelos });
  const res = await handleVehiculos(pedir("modelos?marca=12&anio=2024"), { catalogo, autenticador: PAS_OK, hoy: HOY });
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { modelos });
  assertEquals(llamadas, [{ op: "modelos", args: [12, 2024] }]);
});

Deno.test("GET /versiones: 200 { versiones }; el modelo llega tal cual, con espacios y |", async () => {
  const { catalogo, llamadas } = catalogoFalso({ versiones: VERSIONES });
  const modelo = "CAMARO SS                     L|17";
  const res = await handleVehiculos(
    pedir(`versiones?marca=12&anio=2024&modelo=${encodeURIComponent(modelo)}`),
    { catalogo, autenticador: PAS_OK, hoy: HOY },
  );
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { versiones: VERSIONES });
  assertEquals(llamadas, [{ op: "versiones", args: [12, 2024, modelo] }]);
});

Deno.test("GET /valor: 200 { valor } con el número (CA-9)", async () => {
  const { catalogo, llamadas } = catalogoFalso({ valor: 7_524_000 });
  const res = await handleVehiculos(pedir("valor?infoauto=170502&anio=2007"), { catalogo, autenticador: PAS_OK, hoy: HOY });
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { valor: 7_524_000 });
  assertEquals(llamadas, [{ op: "valor", args: [170502, 2007] }]);
});

Deno.test("GET /valor: sin valor para el año es 200 { valor: null }, no un error", async () => {
  const { catalogo } = catalogoFalso({ valor: null });
  const res = await handleVehiculos(pedir("valor?infoauto=170502&anio=2007"), { catalogo, autenticador: PAS_OK, hoy: HOY });
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { valor: null });
});

Deno.test("lista vacía de modelos o versiones es 200, no un error", async () => {
  const { catalogo } = catalogoFalso({ modelos: [], versiones: [] });
  const deps = { catalogo, autenticador: PAS_OK, hoy: HOY };
  const m = await handleVehiculos(pedir("modelos?marca=99&anio=2007"), deps);
  assertEquals([m.status, await m.json()], [200, { modelos: [] }]);
  const v = await handleVehiculos(pedir("versiones?marca=99&anio=2007&modelo=X"), deps);
  assertEquals([v.status, await v.json()], [200, { versiones: [] }]);
});

const INVALIDOS: Array<[string, string]> = [
  ["modelos sin marca", "modelos?anio=2024"],
  ["modelos sin año", "modelos?marca=12"],
  ["modelos con marca de texto", "modelos?marca=FORD&anio=2024"],
  ["modelos con marca 0", "modelos?marca=0&anio=2024"],
  ["modelos con marca negativa", "modelos?marca=-1&anio=2024"],
  ["modelos con marca decimal", "modelos?marca=1.5&anio=2024"],
  ["modelos con marca que intenta cambiar la ruta", "modelos?marca=12%2F..&anio=2024"],
  ["modelos con año inválido", "modelos?marca=12&anio=1979"],
  ["versiones sin modelo", "versiones?marca=12&anio=2024"],
  ["versiones con modelo vacío", "versiones?marca=12&anio=2024&modelo=%20"],
  ["versiones con modelo «..»", "versiones?marca=12&anio=2024&modelo=.."],
  ["versiones con modelo de 101 caracteres", `versiones?marca=12&anio=2024&modelo=${"A".repeat(101)}`],
  ["valor sin infoauto", "valor?anio=2007"],
  ["valor sin año", "valor?infoauto=170502"],
  ["valor con infoauto de texto", "valor?infoauto=abc&anio=2007"],
  ["valor con infoauto 0", "valor?infoauto=0&anio=2007"],
  ["valor con año de 2 números", "valor?infoauto=170502&anio=07"],
];

for (const [nombre, ruta] of INVALIDOS) {
  Deno.test(`400 SOLICITUD_INVALIDA: ${nombre}, sin consultar a Mercantil`, async () => {
    const { catalogo, llamadas } = catalogoFalso({});
    const res = await handleVehiculos(pedir(ruta), { catalogo, autenticador: PAS_OK, hoy: HOY });
    assertEquals(res.status, 400);
    assertEquals(await res.json(), { error: { code: "SOLICITUD_INVALIDA" } });
    assertEquals(llamadas.length, 0);
  });
}

Deno.test("marca que Mercantil no conoce (ERR0066) es 400 y no 502", async () => {
  const { catalogo } = catalogoFalso({ modelos: new AppError("rechazada", "SOLICITUD_INVALIDA", 400) });
  const res = await handleVehiculos(pedir("modelos?marca=9999&anio=2024"), { catalogo, autenticador: PAS_OK, hoy: HOY });
  assertEquals(res.status, 400);
  assertEquals(await res.json(), { error: { code: "SOLICITUD_INVALIDA" } });
});

for (const ruta of ["marcas", "modelos?marca=12&anio=2024", "versiones?marca=12&anio=2024&modelo=ONIX", "valor?infoauto=1&anio=2007"]) {
  const op = ruta.split("?")[0] as "marcas" | "modelos" | "versiones" | "valor";
  Deno.test(`${op}: Mercantil caído es 502 y el tiempo agotado es 504 (CA-8)`, async () => {
    const caido = catalogoFalso({ [op]: new AppError("HTTP 500", "HTTP_PROVEEDOR", 500) });
    const a = await handleVehiculos(pedir(ruta), { catalogo: caido.catalogo, autenticador: PAS_OK, hoy: HOY });
    assertEquals([a.status, await a.json()], [502, { error: { code: "PROVEEDOR_NO_DISPONIBLE" } }]);
    const lento = catalogoFalso({ [op]: new AppError("abortada", "ABORTED") });
    const b = await handleVehiculos(pedir(ruta), { catalogo: lento.catalogo, autenticador: PAS_OK, hoy: HOY });
    assertEquals([b.status, await b.json()], [504, { error: { code: "TIEMPO_AGOTADO" } }]);
  });

  Deno.test(`${op}: sin token es 401, con POST es 405 y no toca Mercantil (CA-13)`, async () => {
    const { catalogo, llamadas } = catalogoFalso({});
    const sinToken: Autenticador = {
      autenticar: () => Promise.resolve({ ok: false, status: 401, code: "NO_AUTENTICADO" }),
    };
    const a = await handleVehiculos(pedir(ruta), { catalogo, autenticador: sinToken, hoy: HOY });
    assertEquals(a.status, 401);
    const b = await handleVehiculos(pedir(ruta, { method: "POST", body: "{}" }), { catalogo, autenticador: PAS_OK, hoy: HOY });
    assertEquals([b.status, b.headers.get("allow")], [405, "GET"]);
    assertEquals(llamadas.length, 0);
  });
}

Deno.test("el valor espera más que la búsqueda: usa su propio tiempo (SUP-2)", async () => {
  let abortado = false;
  const catalogo = {
    valor: (_i: number, _a: number, signal: AbortSignal) =>
      new Promise((res) => {
        signal.addEventListener("abort", () => (abortado = true));
        setTimeout(() => res(1), 60);
      }),
  } as unknown as CatalogoPuerto;
  const res = await handleVehiculos(pedir("valor?infoauto=1&anio=2007"), {
    catalogo,
    autenticador: PAS_OK,
    hoy: HOY,
    tiempoEsperaBusquedaMs: 10, // si usara este tiempo, abortaría
    tiempoEsperaValorMs: 500,
  });
  assertEquals(res.status, 200);
  assertEquals(abortado, false);
});

Deno.test("nombres heredados de Object no son rutas", async () => {
  for (const nombre of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
    const res = await handleVehiculos(pedir(nombre), { autenticador: PAS_OK, hoy: HOY });
    assertEquals(res.status, 404);
  }
});
