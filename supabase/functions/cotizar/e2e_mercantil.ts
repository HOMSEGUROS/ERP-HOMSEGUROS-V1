// Prueba de punta a punta de POST /cotizar contra la API de DESARROLLO de Mercantil (ERP-327).
//
// No es un test de `deno test`: hace llamadas reales. Cada corrida REGISTRA una cotización en Mercantil
// (`guardar: true`), así que se corre pocas veces y solo contra apidev. No usar credenciales de producción.
//
// Uso (desde la raíz del repo; las variables MERCANTIL_* salen de tu entorno, nunca del repo):
//   docker run --rm --env-file <archivo-con-MERCANTIL_*> -v "$PWD":/app -w /app denoland/deno:latest \
//     run --allow-net --allow-env --no-lock supabase/functions/cotizar/e2e_mercantil.ts [localidad] [cp]
//
// Por defecto cotiza un Fiat Palio 1.4 Fire ELX 2007 en Tandil (CP 7000). Sale con código 1 si no hay al
// menos un plan real (estimado: false) sin error.

import { handleCotizar } from "./handler.ts";
import type { CotizacionCanonica } from "../_shared/types.ts";

const localidad = Deno.args[0] ?? "Tandil";
const codigoPostal = Deno.args[1] ?? "7000";

const solicitud = {
  ramo: "automotor",
  coberturaDeseada: "todo_riesgo",
  conductor: { dni: "30111222", fechaNacimiento: "1985-05-10" }, // dato de prueba, no es una persona real
  vehiculo: { marca: "FIAT", modelo: "PALIO 1.4 FIRE ELX", anio: 2007, patente: "AA000TS" },
  codigoPostal,
  localidad,
  uso: "particular",
};

const inicio = Date.now();
// Esta prueba llama a Mercantil sin pasar por Supabase Auth (ERP-300): el autenticador deja pasar.
const res = await handleCotizar(
  new Request("http://local/cotizar", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(solicitud),
  }),
  {
    autenticador: { autenticar: () => Promise.resolve({ ok: true, usuarioId: "e2e-local" }) },
    // Solo en esta sonda directa de apidev, sin sesión Supabase.
    resolver: () => Promise.resolve({
      prov_mercantil_andina: { productor: Deno.env.get("MERCANTIL_PRODUCTOR_ID") ?? "", organizador: null },
    }),
  },
);
const ms = Date.now() - inicio;
const cuerpo = await res.json();

console.log(`HTTP ${res.status} en ${ms} ms (localidad "${localidad}", CP ${codigoPostal})`);

if (res.status !== 200 || !Array.isArray(cuerpo)) {
  console.error("Respuesta inesperada:", JSON.stringify(cuerpo));
  Deno.exit(1);
}

const planes = cuerpo as CotizacionCanonica[];
for (const p of planes) {
  console.log(
    p.error
      ? `  ERROR  ${p.proveedorId}: ${p.error}`
      : `  plan   ${p.cobertura} | ${p.prima} ${p.moneda} | estimado=${p.estimado}`,
  );
}

const reales = planes.filter((p) => !p.error && p.estimado === false);
if (reales.length === 0) {
  console.error("FALLA: no hay ningún plan real (estimado: false) sin error.");
  Deno.exit(1);
}
console.log(`OK: ${reales.length} plan(es) real(es).`);
