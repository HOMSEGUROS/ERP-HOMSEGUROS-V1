import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  ProvSancorSegurosACL,
  resetSancorTokenCacheForTests,
} from "./prov_sancor_seguros.ts";
import type { HttpClient } from "../../../_shared/httpClient.ts";
import { AppError, type SolicitudCotizacion } from "../../../_shared/types.ts";

const ENV_KEYS = [
  "SANCOR_CLIENT_ID",
  "SANCOR_INTERMEDIARIO_USER",
  "SANCOR_INTERMEDIARIO_PASSWORD",
  "SANCOR_APP_CLIENT",
  "SANCOR_PROD_PRODUCER_CODE",
  "SANCOR_UPPER_PRODUCER_CODE",
  "SANCOR_PRODUCT_CODE",
] as const;

const solicitud = {
  ramo: "automotor",
  conductor: { dni: "30123456", fechaNacimiento: "1990-01-01" },
  coberturaDeseada: "terceros",
  vehiculo: {
    marca: "FIAT",
    modelo: "PALIO 1.4 FIRE ELX",
    anio: 2007,
    patente: "AA000TEST",
    infoauto: 170502,
  },
  codigoPostal: "7000",
  localidad: "Tandil",
  uso: "particular",
  sumaAsegurada: 7524000,
} satisfies SolicitudCotizacion;

const wireLocalidades = {
  localities: [
    { cityId: "14000", cityName: "OTRA", zipCode: "7000" },
    { cityId: "14857", cityName: "TANDIL", zipCode: "7000" },
  ],
};

const wirePlanes = {
  vehicleQuotation: {
    plans: [
      {
        success: true,
        premium: 513497,
        quotaPremiumMonthly: 42792,
        module: { coverageName: "Auto Max 1 (RC solo)" },
      },
      {
        success: true,
        premium: 30668,
        quotaPremiumMonthly: 2556,
        module: { coverageName: "Garage" },
      },
    ],
  },
};

interface Llamada {
  method: string;
  path: string;
  body: unknown;
  headers?: Record<string, string>;
}

class FakeHttp {
  calls: Llamada[] = [];
  token = { id_token: "id-tok", access_token: "acc-tok", expires_in: 86400 };
  localidades: unknown = wireLocalidades;
  respuesta: unknown = wirePlanes;
  cotizar401Restantes = 0;

  post(
    path: string,
    body: unknown,
    _signal: AbortSignal,
    headers?: Record<string, string>,
  ): Promise<unknown> {
    this.calls.push({ method: "POST", path, body, headers });
    if (path.includes("/v2/security/auth0/token")) return Promise.resolve(this.token);
    if (this.cotizar401Restantes > 0) {
      this.cotizar401Restantes -= 1;
      return Promise.reject(new AppError("HTTP 401", "HTTP_PROVEEDOR", 401));
    }
    return Promise.resolve(this.respuesta);
  }

  get(
    path: string,
    _signal: AbortSignal,
    headers?: Record<string, string>,
  ): Promise<unknown> {
    this.calls.push({ method: "GET", path, body: undefined, headers });
    return Promise.resolve(this.localidades);
  }
}

function acl(fake: FakeHttp): ProvSancorSegurosACL {
  return new ProvSancorSegurosACL(fake as unknown as HttpClient, { productorId: 111111, organizadorId: 222 });
}

function signal(): AbortSignal {
  return new AbortController().signal;
}

function cargarEnv(): void {
  Deno.env.set("SANCOR_CLIENT_ID", "client-test");
  Deno.env.set("SANCOR_INTERMEDIARIO_USER", "user-test");
  Deno.env.set("SANCOR_INTERMEDIARIO_PASSWORD", "pass-test");
  Deno.env.set("SANCOR_APP_CLIENT", "Ceibo");
  Deno.env.set("SANCOR_PROD_PRODUCER_CODE", "111");
  Deno.env.set("SANCOR_UPPER_PRODUCER_CODE", "222");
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

Deno.test("sin env devuelve No disponible y no llama HttpClient", async () => {
  limpiarEnv();
  resetSancorTokenCacheForTests();
  const restore = prohibirFetch();
  const fake = new FakeHttp();
  const out = await acl(fake).cotizar(solicitud, signal());
  restore();
  assertEquals(out[0].error, "proveedor no disponible");
  assertEquals(out[0].estimado, true);
  assertEquals(fake.calls.length, 0);
});

Deno.test("signal.aborted devuelve error aborted", async () => {
  limpiarEnv();
  const fake = new FakeHttp();
  const c = new AbortController();
  c.abort();
  const out = await acl(fake).cotizar(solicitud, c.signal);
  assertEquals(out[0].error, "aborted");
  assertEquals(out[0].prima, 0);
  assertEquals(fake.calls.length, 0);
});

Deno.test("mapea planes y manda id_token y vehicleCode de 7 dígitos", async () => {
  cargarEnv();
  resetSancorTokenCacheForTests();
  const restore = prohibirFetch();
  const fake = new FakeHttp();
  const out = await acl(fake).cotizar(solicitud, signal());
  restore();
  limpiarEnv();

  assertEquals(out.length, 2);
  assertEquals(out[0].proveedorId, "prov_sancor_seguros");
  assertEquals(out[0].estimado, false);
  assertEquals(out[0].prima, 42792);
  assertEquals(out[0].cobertura, "Auto Max 1 (RC solo)");
  assertEquals(out[1].prima, 2556);

  const tokenCall = fake.calls.find((c) => c.path.includes("/v2/security/auth0/token"));
  assertEquals(tokenCall?.headers?.gss_apiclient_id, "client-test");
  assertEquals((tokenCall?.body as { app_client: string }).app_client, "Ceibo");

  const loc = fake.calls.find((c) => c.method === "GET");
  assertEquals(loc?.path, "/localities?zipCode=7000&countryCode=AR");
  assertEquals(loc?.headers?.Authorization, "Bearer id-tok");

  const quote = fake.calls.find((c) => c.path.includes("/quotations/vehicle/automotive"));
  const body = quote?.body as {
    vehicleQuotation: {
      zone: { cityCode: number };
      vehicle: { vehicleCode: string };
      intermediary: { prodProducerCode: number; upperProducerCode: number };
    };
  };
  assertEquals(quote?.headers?.Authorization, "Bearer id-tok");
  assertEquals(body.vehicleQuotation.vehicle.vehicleCode, "0170502");
  assertEquals(body.vehicleQuotation.zone.cityCode, 14857);
  assertEquals(body.vehicleQuotation.intermediary.prodProducerCode, 111111);
  assertEquals(body.vehicleQuotation.intermediary.upperProducerCode, 222);
});

Deno.test("sin infoauto o suma no cotiza", async () => {
  cargarEnv();
  resetSancorTokenCacheForTests();
  const fake = new FakeHttp();
  const sinInfo = {
    ...solicitud,
    vehiculo: { ...solicitud.vehiculo!, infoauto: undefined },
  };
  const sinSuma = { ...solicitud, sumaAsegurada: undefined };
  const a = await acl(fake).cotizar(sinInfo, signal());
  const b = await acl(fake).cotizar(sinSuma, signal());
  limpiarEnv();
  assertEquals(a[0].error, "vehículo no encontrado");
  assertEquals(b[0].error, "falta el valor del vehículo");
  assertEquals(fake.calls.length, 0);
});
