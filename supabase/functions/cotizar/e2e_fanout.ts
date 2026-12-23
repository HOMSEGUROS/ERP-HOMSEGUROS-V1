// Live fan-out probe: Mercantil apidev + Sancor pre-catalog.
// Not a `deno test`. Each run quotes both insurers. Direct probe only. This does not validate the PAS session or RLS.
//
// From repo root (Mercantil in .env, Sancor in env — both gitignored):
//   set -a && source .env && source env && set +a
//   deno run --allow-net --allow-env --no-lock supabase/functions/cotizar/e2e_fanout.ts
//
// Optional args: [localidad] [cp] [infoauto] [suma]
// Requires SANCOR_PROD_PRODUCER_CODE and SANCOR_UPPER_PRODUCER_CODE (intermediary pair).

import { ProvMercantilAndinaACL } from "./acl/mappers/prov_mercantil_andina.ts";
import { ProvSancorSegurosACL } from "./acl/mappers/prov_sancor_seguros.ts";
import { HttpClient } from "../_shared/httpClient.ts";
import { getOrCreateCB } from "../_shared/circuitBreaker.ts";
import { Orquestador } from "./orquestador.ts";
import type { CotizacionCanonica, SolicitudCotizacion } from "../_shared/types.ts";

import { TIEMPO_ESPERA_AUTOMOTOR_MS as TIEMPO_ESPERA_FANOUT_MS } from "./handler.ts";

const localidad = Deno.args[0] ?? "Tandil";
const codigoPostal = Deno.args[1] ?? "7000";
const infoauto = Number(Deno.args[2] ?? "170502");
const sumaAsegurada = Number(Deno.args[3] ?? "7524000");

function exigirHost(nombre: string, url: string, permitido: (host: string) => boolean): string {
  if (!url) {
    console.error(`Falta ${nombre}`);
    Deno.exit(1);
  }
  const host = new URL(url).hostname;
  if (!permitido(host)) {
    console.error(`ABORT: ${nombre} host=${host}`);
    Deno.exit(1);
  }
  return url;
}

const mercantilBase = exigirHost(
  "MERCANTIL_API_BASE",
  Deno.env.get("MERCANTIL_API_BASE") ?? "",
  (h) => h === "apidev.mercantilandina.com.ar",
);
const sancorBase = exigirHost(
  "SANCOR_API_BASE",
  Deno.env.get("SANCOR_API_BASE") ??
    "https://external-pre-api.gruposancorseguros.com/apissa/pre-catalog",
  (h) => h === "external-pre-api.gruposancorseguros.com",
);

for (
  const k of [
    "MERCANTIL_PRODUCTOR_ID",
    "SANCOR_CLIENT_ID",
    "SANCOR_INTERMEDIARIO_USER",
    "SANCOR_INTERMEDIARIO_PASSWORD",
    "SANCOR_PROD_PRODUCER_CODE",
    "SANCOR_UPPER_PRODUCER_CODE",
  ]
) {
  if (!Deno.env.get(k)) {
    console.error(`Falta ${k} (productor y organizador son el par medido en ERP-341)`);
    Deno.exit(1);
  }
}

const solicitud: SolicitudCotizacion = {
  ramo: "automotor",
  conductor: { dni: "30123456", fechaNacimiento: "1985-05-10" },
  coberturaDeseada: "todo_riesgo",
  vehiculo: {
    marca: "FIAT",
    modelo: "PALIO 1.4 FIRE ELX",
    anio: 2007,
    patente: "AA000TS",
    infoauto,
  },
  codigoPostal,
  localidad,
  uso: "particular",
  sumaAsegurada,
};

const httpM = new HttpClient(mercantilBase, getOrCreateCB("prov_mercantil_andina"));
const httpS = new HttpClient(sancorBase, getOrCreateCB("prov_sancor_seguros"));
const orquestador = new Orquestador(
  [
    new ProvMercantilAndinaACL(httpM, { productorId: Number(Deno.env.get("MERCANTIL_PRODUCTOR_ID")) }),
    new ProvSancorSegurosACL(httpS, {
      productorId: Number(Deno.env.get("SANCOR_PROD_PRODUCER_CODE")),
      organizadorId: Number(Deno.env.get("SANCOR_UPPER_PRODUCER_CODE")),
    }),
  ],
  TIEMPO_ESPERA_FANOUT_MS,
);

const inicio = Date.now();
const planes = await orquestador.cotizarEnParalelo(solicitud);
const ms = Date.now() - inicio;

console.log(
  `fan-out ${ms} ms (timeout ${TIEMPO_ESPERA_FANOUT_MS}) Palio infoauto=${infoauto} ${localidad} ${codigoPostal}`,
);

const porProveedor = new Map<string, CotizacionCanonica[]>();
for (const p of planes) {
  const lista = porProveedor.get(p.proveedorId) ?? [];
  lista.push(p);
  porProveedor.set(p.proveedorId, lista);
}

for (const [id, lista] of porProveedor) {
  const reales = lista.filter((p) => !p.error && p.estimado === false);
  const errores = lista.filter((p) => p.error);
  console.log(`\n${id}: ${reales.length} plan(es), ${errores.length} error(es)`);
  for (const p of lista) {
    console.log(
      p.error
        ? `  ERROR  ${p.error}`
        : `  plan   ${p.cobertura} | ${p.prima} ${p.moneda} | estimado=${p.estimado}`,
    );
  }
}

const mercantilOk = (porProveedor.get("prov_mercantil_andina") ?? []).some(
  (p) => !p.error && p.estimado === false,
);
const sancorOk = (porProveedor.get("prov_sancor_seguros") ?? []).some(
  (p) => !p.error && p.estimado === false,
);
if (!mercantilOk || !sancorOk) {
  console.error("\nFALLA: fan-out incompleto (hace falta al menos un plan real de cada ACL).");
  Deno.exit(1);
}
console.log("\nOK: Mercantil y Sancor devolvieron planes en el mismo fan-out.");
