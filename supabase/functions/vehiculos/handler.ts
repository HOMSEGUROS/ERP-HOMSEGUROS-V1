// Handler HTTP de la función vehiculos — ERP-333 (T-3 y T-4). Contrato en ADR-005.
// Orden: ruta, método, autenticación (antes de tocar Mercantil), validación, servicio.

import { AppError } from "../_shared/types.ts";
import { getOrCreateCB } from "../_shared/circuitBreaker.ts";
import { HttpClient } from "../_shared/httpClient.ts";
import { Autenticador, autenticadorPorDefecto } from "../_shared/auth.ts";
import { anioValido, MAX_TEXTO, normalizarTexto, textoConsultable } from "./normalizar.ts";
import { CatalogoPuerto, ServicioVehiculos, TIEMPO_ESPERA_BUSQUEDA_MS } from "./servicio.ts";

export interface HandleVehiculosDeps {
  catalogo?: CatalogoPuerto;
  autenticador?: Autenticador;
  hoy?: () => Date;
  tiempoEsperaBusquedaMs?: number;
}

function json(status: number, payload: unknown, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json", ...extraHeaders },
  });
}

function errorDe(status: number, code: string, extraHeaders?: Record<string, string>): Response {
  return json(status, { error: { code } }, extraHeaders);
}

function catalogoPorDefecto(): CatalogoPuerto {
  const baseUrl = Deno.env.get("MERCANTIL_API_BASE") ?? "";
  // Circuit breaker propio: no comparte estado con las cotizaciones de cotizar (spec 4.4).
  return new ServicioVehiculos(new HttpClient(baseUrl, getOrCreateCB("vehiculos_mercantil")));
}

function accionDe(pathname: string): string | null {
  const m = pathname.match(/(?:^|\/)vehiculos\/([a-z]+)\/?$/);
  return m ? m[1] : null;
}

// Cualquier fallo del proveedor es 502, salvo el tiempo agotado. Sin detalles internos.
function errorDeProveedor(err: unknown): Response {
  if (err instanceof AppError && err.code === "ABORTED") return errorDe(504, "TIEMPO_AGOTADO");
  return errorDe(502, "PROVEEDOR_NO_DISPONIBLE");
}

async function conTiempo<T>(ms: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  // AbortSignal.timeout rechazaría con TimeoutError y HttpClient solo reconoce AbortError.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fn(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function buscar(url: URL, deps: HandleVehiculosDeps): Promise<Response> {
  const crudo = url.searchParams.get("q");
  const anioCrudo = url.searchParams.get("anio");
  if (crudo === null || anioCrudo === null || !/^\d{4}$/.test(anioCrudo)) {
    return errorDe(400, "SOLICITUD_INVALIDA");
  }
  // El front ya corta en 30 (CA-3). Lo que llega más largo no es de la pantalla: se rechaza.
  const q = normalizarTexto(crudo);
  const anio = Number(anioCrudo);
  if (q.length > MAX_TEXTO || !textoConsultable(q) || !anioValido(anio, (deps.hoy ?? (() => new Date()))())) {
    return errorDe(400, "SOLICITUD_INVALIDA");
  }
  const catalogo = deps.catalogo ?? catalogoPorDefecto();
  try {
    const ms = deps.tiempoEsperaBusquedaMs ?? TIEMPO_ESPERA_BUSQUEDA_MS;
    return json(200, await conTiempo(ms, (signal) => catalogo.buscar(q, anio, signal)));
  } catch (err) {
    return errorDeProveedor(err);
  }
}

export async function handleVehiculos(
  req: Request,
  deps: HandleVehiculosDeps = {},
): Promise<Response> {
  const url = new URL(req.url);
  const accion = accionDe(url.pathname);
  if (accion !== "buscar") return errorDe(404, "RUTA_NO_ENCONTRADA");

  if (req.method !== "GET") {
    return errorDe(405, "METODO_NO_PERMITIDO", { allow: "GET" });
  }

  const autenticador = deps.autenticador ?? autenticadorPorDefecto();
  if (autenticador === null) return errorDe(503, "AUTENTICACION_NO_DISPONIBLE");
  const acceso = await autenticador.autenticar(req);
  if (!acceso.ok) {
    return errorDe(
      acceso.status,
      acceso.code,
      acceso.status === 401 ? { "www-authenticate": "Bearer" } : undefined,
    );
  }

  return await buscar(url, deps);
}
