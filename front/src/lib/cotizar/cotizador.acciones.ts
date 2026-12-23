"use server";

import { verifySession } from "../auth/dal";
import { getAccessToken } from "../auth/session";
import type { ResultadoHub } from "./hub";
import { HubCotizacionesHttp } from "./hub.http";
import { armarSolicitudHub } from "./solicitud-hub";
import { normalizarDniConductor } from "./vehiculo";
import { vehiculoDesdeEntrada } from "./vehiculo-entrada";

// Server Action que consulta al hub de cotizaciones por el vehículo (ERP-330). Corre en el servidor porque
// el hub no acepta llamadas desde el navegador (responde 405 al preflight) y porque el token del PAS no
// debe salir de acá. El argumento viene del navegador y no es confiable: se valida la sesión y el rol,
// se revalida el vehículo y la solicitud se arma de nuevo, sin copiar nada de lo que mandó el cliente.
//
// Cada llamada registra una cotización real en Mercantil (`guardar: true`): quien la use no debe
// dispararla dos veces por la misma consulta.
const RUTA_HUB = "/functions/v1/cotizar";

function urlDelHub(): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base.replace(/\/+$/, "")}${RUTA_HUB}`;
}

export async function cotizarVehiculoAccion(entrada: unknown, conductor?: unknown): Promise<ResultadoHub> {
  const sesion = await verifySession();
  if (sesion.rol !== "pas") throw new Error("Sin permiso");

  const vehiculo = vehiculoDesdeEntrada(entrada, new Date().getFullYear());
  // Lo que respondería el hub: no se le manda algo que ya se sabe inválido.
  const dni = normalizarDniConductor(conductor);
  if (!vehiculo || dni === null) return { tipo: "error_hub", status: 400 };

  const url = urlDelHub();
  if (!url) return { tipo: "error_hub", status: 500 };

  const token = await getAccessToken();
  if (!token) return { tipo: "error_hub", status: 401 };

  return new HubCotizacionesHttp({ url }).cotizar(armarSolicitudHub(vehiculo, dni), { token });
}
