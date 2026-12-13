import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ServicioVehiculos } from "./servicio.ts";
import { AppError } from "../_shared/types.ts";
import type { HttpClient } from "../_shared/httpClient.ts";
import {
  resetMercantilTokenCacheForTests,
  setMercantilNowForTests,
} from "../_shared/mercantil.ts";

const ENV: Record<string, string> = {
  MERCANTIL_API_BASE: "https://api.test",
  MERCANTIL_SUBSCRIPTION_KEY: "sub-test",
  MERCANTIL_CLIENT_ID: "cid",
  MERCANTIL_USERNAME: "u",
  MERCANTIL_PASSWORD: "p",
  MERCANTIL_PRODUCTOR_ID: "1",
};

const signal = new AbortController().signal;

// Forma real de GET /vehiculos/v1/?q=palio 1.4&anio=2007 (apidev): codigo, nombre, propulsion, infoauto.
const wire = {
  datos: [
    { codigo: 20512, nombre: "FIAT PALIO 1.4 FIRE ELX", propulsion: "NAFTA", infoauto: 20512 },
    { codigo: 20513, nombre: "FIAT PALIO 1.4 FIRE", propulsion: "NAFTA", infoauto: 20513 },
  ],
  cantidad: 2,
  total: 2,
};

interface Llamada {
  metodo: "GET" | "POST";
  path: string;
  headers?: Record<string, string>;
}

function clienteFalso(getRespuestas: Array<unknown | AppError>) {
  const llamadas: Llamada[] = [];
  let g = 0;
  const cliente = {
    post: (path: string, _b: unknown, _s: AbortSignal, headers?: Record<string, string>) => {
      llamadas.push({ metodo: "POST", path, headers });
      return Promise.resolve({ access_token: `jwt-${llamadas.filter((l) => l.metodo === "POST").length}`, expires_in: 3600 });
    },
    get: (path: string, _s: AbortSignal, headers?: Record<string, string>) => {
      llamadas.push({ metodo: "GET", path, headers });
      const r = getRespuestas[Math.min(g++, getRespuestas.length - 1)];
      return r instanceof AppError ? Promise.reject(r) : Promise.resolve(r);
    },
  } as unknown as HttpClient;
  return { cliente, llamadas };
}

function conEntorno(fn: () => Promise<void>, env = ENV) {
  return async () => {
    const guardado = Object.keys(ENV).map((k) => [k, Deno.env.get(k)] as const);
    for (const k of Object.keys(ENV)) Deno.env.delete(k);
    for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
    resetMercantilTokenCacheForTests();
    setMercantilNowForTests(() => 1_000_000);
    try {
      await fn();
    } finally {
      resetMercantilTokenCacheForTests();
      setMercantilNowForTests(() => Date.now());
      for (const [k, v] of guardado) {
        if (v === undefined) Deno.env.delete(k);
        else Deno.env.set(k, v);
      }
    }
  };
}

Deno.test(
  "buscar pide a Mercantil con q codificado, anio, limit 20 y tipo AUTO, y mapea la lista",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([wire]);
    const r = await new ServicioVehiculos(cliente).buscar("Citroen C3", 2007, signal);
    assertEquals(r, {
      resultados: [
        { infoauto: 20512, nombre: "FIAT PALIO 1.4 FIRE ELX" },
        { infoauto: 20513, nombre: "FIAT PALIO 1.4 FIRE" },
      ],
      total: 2,
    });
    const get = llamadas.find((l) => l.metodo === "GET")!;
    assertEquals(get.path, "/vehiculos/v1/?q=Citroen%20C3&anio=2007&limit=20&tipo=AUTO");
    assertEquals(get.headers?.Authorization, "Bearer jwt-1");
    assertEquals(get.headers?.["Ocp-Apim-Subscription-Key"], "sub-test");
  }),
);

Deno.test(
  "buscar descarta entradas sin infoauto entero o sin nombre y usa el total de Mercantil",
  conEntorno(async () => {
    const { cliente } = clienteFalso([{
      datos: [
        { nombre: "SIN CODIGO" },
        { nombre: "", infoauto: 5 },
        { nombre: "CODIGO TEXTO", infoauto: "7" },
        { nombre: "BUENO", infoauto: 9 },
      ],
      total: 57,
    }]);
    const r = await new ServicioVehiculos(cliente).buscar("bueno", 2020, signal);
    assertEquals(r, { resultados: [{ infoauto: 9, nombre: "BUENO" }], total: 57 });
  }),
);

Deno.test(
  "buscar con respuesta vacía o sin datos devuelve lista vacía",
  conEntorno(async () => {
    const { cliente } = clienteFalso([{ datos: [], cantidad: 0, total: 0 }, {}]);
    const s = new ServicioVehiculos(cliente);
    assertEquals(await s.buscar("zzz", 2007, signal), { resultados: [], total: 0 });
    assertEquals(await s.buscar("zzz", 2007, signal), { resultados: [], total: 0 });
  }),
);

Deno.test(
  "ante 401 invalida el token, pide otro y reintenta una sola vez",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([new AppError("HTTP 401", "HTTP_PROVEEDOR", 401), wire]);
    const r = await new ServicioVehiculos(cliente).buscar("palio", 2007, signal);
    assertEquals(r.resultados.length, 2);
    assertEquals(llamadas.filter((l) => l.metodo === "POST").length, 2);
    const gets = llamadas.filter((l) => l.metodo === "GET");
    assertEquals(gets.map((g) => g.headers?.Authorization), ["Bearer jwt-1", "Bearer jwt-2"]);
  }),
);

Deno.test(
  "un segundo 401 no se reintenta y falla",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([new AppError("HTTP 401", "HTTP_PROVEEDOR", 401)]);
    await assertRejects(() => new ServicioVehiculos(cliente).buscar("palio", 2007, signal), AppError);
    assertEquals(llamadas.filter((l) => l.metodo === "GET").length, 2);
  }),
);

Deno.test(
  "un 500 de Mercantil no se reintenta",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([new AppError("HTTP 500", "HTTP_PROVEEDOR", 500)]);
    await assertRejects(() => new ServicioVehiculos(cliente).buscar("palio", 2007, signal), AppError);
    assertEquals(llamadas.filter((l) => l.metodo === "GET").length, 1);
  }),
);

Deno.test(
  "sin la configuración de Mercantil falla con CONFIG_PROVEEDOR y no llama a nadie",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([wire]);
    const err = await assertRejects(
      () => new ServicioVehiculos(cliente).buscar("palio", 2007, signal),
      AppError,
    );
    assertEquals((err as AppError).code, "CONFIG_PROVEEDOR");
    assertEquals(llamadas.length, 0);
  }, {}),
);
