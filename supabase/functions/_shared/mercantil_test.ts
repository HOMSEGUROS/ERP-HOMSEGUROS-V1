// Tests del cliente compartido de Mercantil — ERP-333 (T-2). Sin red: HttpClient falso.

import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  cabecerasAuth,
  type ConfigMercantil,
  es401,
  invalidarToken,
  leerConfig,
  obtenerJWT,
  resetMercantilTokenCacheForTests,
  setMercantilNowForTests,
} from "./mercantil.ts";
import type { HttpClient } from "./httpClient.ts";
import { AppError } from "./types.ts";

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

const config: ConfigMercantil = {
  subscriptionKey: "sub-test",
  clientId: "cid-test",
  username: "user-test",
  password: "pass-test",
  grantType: "password",
  productorId: 1,
  comision: 10,
  bonificacion: 10,
};

const signal = new AbortController().signal;

function clienteFalso(respuestas: Array<{ access_token?: string; expires_in?: number }>) {
  const llamadas: Array<{ path: string; body: unknown; headers?: Record<string, string> }> = [];
  const cliente = {
    post: (path: string, body: unknown, _s: AbortSignal, headers?: Record<string, string>) => {
      llamadas.push({ path, body, headers });
      const r = respuestas[Math.min(llamadas.length - 1, respuestas.length - 1)];
      return Promise.resolve(r);
    },
  } as unknown as HttpClient;
  return { cliente, llamadas };
}

function conReloj(ahora: { v: number }, fn: () => Promise<void>) {
  return async () => {
    resetMercantilTokenCacheForTests();
    setMercantilNowForTests(() => ahora.v);
    try {
      await fn();
    } finally {
      resetMercantilTokenCacheForTests();
      setMercantilNowForTests(() => Date.now());
    }
  };
}

Deno.test(
  "token vigente: dos pedidos hacen un solo login",
  conReloj({ v: 1_000_000 }, async () => {
    const { cliente, llamadas } = clienteFalso([{ access_token: "t1", expires_in: 3600 }]);
    assertEquals(await obtenerJWT(cliente, config, signal), "t1");
    assertEquals(await obtenerJWT(cliente, config, signal), "t1");
    assertEquals(llamadas.length, 1);
    assertEquals(llamadas[0].path, "/credenciales/v2/");
    assertEquals(llamadas[0].headers?.["Ocp-Apim-Subscription-Key"], "sub-test");
    assertEquals(llamadas[0].headers?.["content-type"], "application/x-www-form-urlencoded");
  }),
);

Deno.test("renueva el token cuando falta menos de 60 s para vencer", async () => {
  const ahora = { v: 1_000_000 };
  await conReloj(ahora, async () => {
    const { cliente, llamadas } = clienteFalso([
      { access_token: "t1", expires_in: 3600 },
      { access_token: "t2", expires_in: 3600 },
    ]);
    assertEquals(await obtenerJWT(cliente, config, signal), "t1");
    ahora.v += 3_540_000 - 1; // 1 ms antes del margen
    assertEquals(await obtenerJWT(cliente, config, signal), "t1");
    ahora.v += 1; // justo en el margen
    assertEquals(await obtenerJWT(cliente, config, signal), "t2");
    assertEquals(llamadas.length, 2);
  })();
});

Deno.test(
  "pedidos a la vez comparten un solo login",
  conReloj({ v: 1_000_000 }, async () => {
    const { cliente, llamadas } = clienteFalso([{ access_token: "t1", expires_in: 3600 }]);
    const [a, b] = await Promise.all([
      obtenerJWT(cliente, config, signal),
      obtenerJWT(cliente, config, signal),
    ]);
    assertEquals([a, b], ["t1", "t1"]);
    assertEquals(llamadas.length, 1);
  }),
);

Deno.test(
  "sin access_token en la respuesta falla con TOKEN_PROVEEDOR y no deja token",
  conReloj({ v: 1_000_000 }, async () => {
    const { cliente } = clienteFalso([{}]);
    const err = await assertRejects(() => obtenerJWT(cliente, config, signal), AppError);
    assertEquals((err as AppError).code, "TOKEN_PROVEEDOR");
    assertEquals(invalidarToken(), false);
  }),
);

Deno.test(
  "invalidarToken avisa si había token y obliga a un login nuevo",
  conReloj({ v: 1_000_000 }, async () => {
    const { cliente, llamadas } = clienteFalso([
      { access_token: "t1", expires_in: 3600 },
      { access_token: "t2", expires_in: 3600 },
    ]);
    assertEquals(invalidarToken(), false);
    await obtenerJWT(cliente, config, signal);
    assertEquals(invalidarToken(), true);
    assertEquals(await obtenerJWT(cliente, config, signal), "t2");
    assertEquals(llamadas.length, 2);
  }),
);

Deno.test("es401 reconoce solo AppError con httpStatus 401", () => {
  assertEquals(es401(new AppError("x", "HTTP", 401)), true);
  assertEquals(es401(new AppError("x", "HTTP", 500)), false);
  assertEquals(es401(new Error("401")), false);
  assertEquals(es401(undefined), false);
});

Deno.test("cabecerasAuth pone la clave de suscripción y el Bearer solo si hay token", () => {
  assertEquals(cabecerasAuth(config), { "Ocp-Apim-Subscription-Key": "sub-test" });
  assertEquals(cabecerasAuth(config, "abc"), {
    "Ocp-Apim-Subscription-Key": "sub-test",
    Authorization: "Bearer abc",
  });
});

Deno.test("leerConfig lee el env, aplica defectos y marca inválida si falta algo", () => {
  const guardado = ENV_KEYS.map((k) => [k, Deno.env.get(k)] as const);
  try {
    for (const k of ENV_KEYS) Deno.env.delete(k);
    assertEquals(leerConfig(), "invalida");

    Deno.env.set("MERCANTIL_API_BASE", "https://api.test");
    Deno.env.set("MERCANTIL_SUBSCRIPTION_KEY", "sub");
    Deno.env.set("MERCANTIL_CLIENT_ID", "cid");
    Deno.env.set("MERCANTIL_USERNAME", "u");
    Deno.env.set("MERCANTIL_PASSWORD", "p");
    assertEquals(leerConfig(), "invalida"); // falta MERCANTIL_PRODUCTOR_ID

    Deno.env.set("MERCANTIL_PRODUCTOR_ID", "77");
    assertEquals(leerConfig(), {
      subscriptionKey: "sub",
      clientId: "cid",
      username: "u",
      password: "p",
      grantType: "password",
      productorId: 77,
      comision: 10,
      bonificacion: 10,
    });

    Deno.env.set("MERCANTIL_COMISION", "no-numero");
    assertEquals(leerConfig(), "invalida");
  } finally {
    for (const [k, v] of guardado) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
});
