// Handler HTTP de la función vehiculos — ERP-333 (T-3 y T-4). Contrato en ADR-005.
// Orden: ruta, método, autenticación (antes de tocar Mercantil), validación, servicio.

import { AppError } from "../_shared/types.ts";
import { getOrCreateCB } from "../_shared/circuitBreaker.ts";
import { HttpClient } from "../_shared/httpClient.ts";
import { Autenticador, autenticadorPorDefecto } from "../_shared/auth.ts";
import { anioValido, MAX_TEXTO, normalizarTexto, textoConsultable } from "./normalizar.ts";

const MAX_MODELO = 100;
import {
  CatalogoPuerto,
  ServicioVehiculos,
  TIEMPO_ESPERA_BUSQUEDA_MS,
  TIEMPO_ESPERA_VALOR_MS,
} from "./servicio.ts";

export interface HandleVehiculosDeps {
  catalogo?: CatalogoPuerto;
  autenticador?: Autenticador;
  hoy?: () => Date;
  tiempoEsperaBusquedaMs?: number;
  tiempoEsperaValorMs?: number;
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

let catalogoCompartido: CatalogoPuerto | null = null;

function catalogoPorDefecto(): CatalogoPuerto {
  // Una sola instancia por proceso: así la caché de marcas (1 hora) sobrevive entre pedidos.
  if (catalogoCompartido) return catalogoCompartido;
  const baseUrl = Deno.env.get("MERCANTIL_API_BASE") ?? "";
  // Circuit breaker propio: no comparte estado con las cotizaciones de cotizar (spec 4.4).
  catalogoCompartido = new ServicioVehiculos(
    new HttpClient(baseUrl, getOrCreateCB("vehiculos_mercantil")),
  );
  return catalogoCompartido;
}

function accionDe(pathname: string): string | null {
  const m = pathname.match(/(?:^|\/)vehiculos\/([a-z]+)\/?$/);
  return m ? m[1] : null;
}

// Cualquier fallo del proveedor es 502, salvo el tiempo agotado y la entrada que Mercantil rechaza
// (una marca que no existe). Sin detalles internos.
function errorDeProveedor(err: unknown): Response {
  if (err instanceof AppError) {
    if (err.code === "ABORTED") return errorDe(504, "TIEMPO_AGOTADO");
    if (err.code === "SOLICITUD_INVALIDA") return errorDe(400, "SOLICITUD_INVALIDA");
  }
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

const INVALIDA = () => errorDe(400, "SOLICITUD_INVALIDA");

async function responder<T>(
  ms: number,
  consulta: (signal: AbortSignal) => Promise<T>,
  formar: (r: T) => unknown = (r) => r,
): Promise<Response> {
  try {
    return json(200, formar(await conTiempo(ms, consulta)));
  } catch (err) {
    return errorDeProveedor(err);
  }
}

function anioDe(url: URL, deps: HandleVehiculosDeps): number | null {
  const crudo = url.searchParams.get("anio");
  if (crudo === null || !/^\d{4}$/.test(crudo)) return null;
  const anio = Number(crudo);
  return anioValido(anio, (deps.hoy ?? (() => new Date()))()) ? anio : null;
}

// El código de marca de Mercantil es un entero (12 = Chevrolet).
function enteroPositivoDe(url: URL, nombre: string): number | null {
  const crudo = url.searchParams.get(nombre);
  if (crudo === null || !/^\d{1,9}$/.test(crudo)) return null;
  const n = Number(crudo);
  return n > 0 ? n : null;
}

// El modelo viaja en la ruta de Mercantil: no puede ser vacío ni «.» o «..», que cambiarían la ruta.
function modeloDe(url: URL): string | null {
  const modelo = url.searchParams.get("modelo");
  if (modelo === null || modelo.trim() === "" || /^\.+$/.test(modelo.trim())) return null;
  return modelo.length <= MAX_MODELO ? modelo : null;
}

type Ruta = (url: URL, deps: HandleVehiculosDeps) => Promise<Response>;

const RUTAS: Record<string, Ruta> = {
  buscar: (url, deps) => {
    const crudo = url.searchParams.get("q");
    const anio = anioDe(url, deps);
    if (crudo === null || anio === null) return Promise.resolve(INVALIDA());
    // El front ya corta en 30 (CA-3). Lo que llega más largo no es de la pantalla: se rechaza.
    const q = normalizarTexto(crudo);
    if (q.length > MAX_TEXTO || !textoConsultable(q)) return Promise.resolve(INVALIDA());
    const catalogo = deps.catalogo ?? catalogoPorDefecto();
    return responder(deps.tiempoEsperaBusquedaMs ?? TIEMPO_ESPERA_BUSQUEDA_MS, (s) => catalogo.buscar(q, anio, s));
  },

  marcas: (_url, deps) => {
    const catalogo = deps.catalogo ?? catalogoPorDefecto();
    return responder(
      deps.tiempoEsperaBusquedaMs ?? TIEMPO_ESPERA_BUSQUEDA_MS,
      (s) => catalogo.marcas(s),
      (marcas) => ({ marcas }),
    );
  },

  modelos: (url, deps) => {
    const marca = enteroPositivoDe(url, "marca");
    const anio = anioDe(url, deps);
    if (marca === null || anio === null) return Promise.resolve(INVALIDA());
    const catalogo = deps.catalogo ?? catalogoPorDefecto();
    return responder(
      deps.tiempoEsperaBusquedaMs ?? TIEMPO_ESPERA_BUSQUEDA_MS,
      (s) => catalogo.modelos(marca, anio, s),
      (modelos) => ({ modelos }),
    );
  },

  versiones: (url, deps) => {
    const marca = enteroPositivoDe(url, "marca");
    const anio = anioDe(url, deps);
    const modelo = modeloDe(url);
    if (marca === null || anio === null || modelo === null) return Promise.resolve(INVALIDA());
    const catalogo = deps.catalogo ?? catalogoPorDefecto();
    return responder(
      deps.tiempoEsperaBusquedaMs ?? TIEMPO_ESPERA_BUSQUEDA_MS,
      (s) => catalogo.versiones(marca, anio, modelo, s),
      (versiones) => ({ versiones }),
    );
  },

  valor: (url, deps) => {
    const infoauto = enteroPositivoDe(url, "infoauto");
    const anio = anioDe(url, deps);
    if (infoauto === null || anio === null) return Promise.resolve(INVALIDA());
    const catalogo = deps.catalogo ?? catalogoPorDefecto();
    return responder(
      deps.tiempoEsperaValorMs ?? TIEMPO_ESPERA_VALOR_MS,
      (s) => catalogo.valor(infoauto, anio, s),
      (valor) => ({ valor }),
    );
  },
};

export async function handleVehiculos(
  req: Request,
  deps: HandleVehiculosDeps = {},
): Promise<Response> {
  const url = new URL(req.url);
  const accion = accionDe(url.pathname);
  const ruta = accion !== null && Object.hasOwn(RUTAS, accion) ? RUTAS[accion] : null;
  if (ruta === null) return errorDe(404, "RUTA_NO_ENCONTRADA");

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

  return await ruta(url, deps);
}
