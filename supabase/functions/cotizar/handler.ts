// Handler HTTP: validación DTO (ADR-007) + un ServicioCotizacion por request.
// Envelope ADR-005. El flujo de cotización no usa Not Implemented.

import {
  CotizacionCanonica,
  SolicitudCotizacion,
  VehiculoSolicitud,
} from "../_shared/types.ts";
import { getOrCreateCB } from "../_shared/circuitBreaker.ts";
import { HttpClient } from "../_shared/httpClient.ts";
import { Orquestador } from "./orquestador.ts";
import { ServicioCotizacion } from "./servicio.ts";
import { ProvMercantilAndinaACL } from "./acl/mappers/prov_mercantil_andina.ts";
import { Autenticador, autenticadorPorDefecto } from "../_shared/auth.ts";

const RAMOS = new Set(["automotor", "hogar"]);
const COBERTURAS = new Set(["terceros", "terceros_completo", "todo_riesgo"]);
const TIPOS_PROPIEDAD = new Set(["casa", "departamento", "consorcio", "comercio"]);
const USOS = new Set(["particular", "comercial"]);
const MAX_LOCALIDAD = 100;
// Mercantil tarda ~11 a 12 s solo en cotizar (medido en apidev, ERP-327): no entra en los 4 s globales.
export const TIEMPO_ESPERA_MERCANTIL_MS = 25_000;
const CLAVES_SOLICITUD = [
  "ramo",
  "conductor",
  "coberturaDeseada",
  "vehiculo",
  "inmueble",
  "codigoPostal",
  "localidad",
  "uso",
  "gnc",
  "ceroKm",
  "sumaAsegurada",
] as const;

export interface CotizarPuerto {
  cotizar(solicitud: SolicitudCotizacion): Promise<CotizacionCanonica[]>;
}

export interface HandleCotizarDeps {
  servicio?: CotizarPuerto;
  // Quién puede cotizar (ADR-006, ERP-300). Por defecto valida contra Supabase Auth.
  autenticador?: Autenticador;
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

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function clavesPermitidas(valor: Record<string, unknown>, permitidas: readonly string[]): boolean {
  return Object.keys(valor).every((clave) => permitidas.includes(clave));
}

function esTexto(valor: unknown): valor is string {
  return typeof valor === "string";
}

function esNumero(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isFinite(valor);
}

function conductorValido(valor: unknown): boolean {
  if (!esRegistro(valor) || !clavesPermitidas(valor, ["dni", "fechaNacimiento"])) return false;
  return esTexto(valor.dni) && esTexto(valor.fechaNacimiento);
}

function vehiculoValido(valor: unknown): valor is VehiculoSolicitud {
  if (
    !esRegistro(valor) ||
    !clavesPermitidas(valor, ["marca", "modelo", "anio", "patente", "infoauto"])
  ) {
    return false;
  }
  if (!esNumero(valor.anio) || !esTexto(valor.patente)) {
    return false;
  }
  if (valor.infoauto !== undefined) {
    if (typeof valor.infoauto !== "number" || !Number.isInteger(valor.infoauto) || valor.infoauto <= 0) {
      return false;
    }
    if (valor.marca !== undefined && !esTexto(valor.marca)) return false;
    if (valor.modelo !== undefined && !esTexto(valor.modelo)) return false;
    return true;
  }
  return esTexto(valor.marca) && esTexto(valor.modelo);
}

function inmuebleValido(valor: unknown): boolean {
  if (!esRegistro(valor) || !clavesPermitidas(valor, ["direccion", "tipoPropiedad", "anioConstruccion"])) {
    return false;
  }
  if (!esTexto(valor.direccion) || typeof valor.tipoPropiedad !== "string" || !TIPOS_PROPIEDAD.has(valor.tipoPropiedad)) {
    return false;
  }
  return valor.anioConstruccion === undefined || esNumero(valor.anioConstruccion);
}

function opcionalesValidos(body: Record<string, unknown>): boolean {
  if (body.codigoPostal !== undefined) {
    if (!esTexto(body.codigoPostal) || !/^\d{4}$/.test(body.codigoPostal)) return false;
  }
  if (body.localidad !== undefined) {
    if (!esTexto(body.localidad) || body.localidad.trim() === "" || body.localidad.length > MAX_LOCALIDAD) {
      return false;
    }
  }
  if (body.uso !== undefined) {
    if (typeof body.uso !== "string" || !USOS.has(body.uso)) return false;
  }
  if (body.gnc !== undefined && typeof body.gnc !== "boolean") return false;
  if (body.ceroKm !== undefined && typeof body.ceroKm !== "boolean") return false;
  if (body.sumaAsegurada !== undefined && !esNumero(body.sumaAsegurada)) return false;
  return true;
}

function solicitudValida(body: unknown): body is SolicitudCotizacion {
  if (!esRegistro(body) || !clavesPermitidas(body, CLAVES_SOLICITUD)) {
    return false;
  }
  if (typeof body.ramo !== "string" || !RAMOS.has(body.ramo)) return false;
  // En automotor, conductor y coberturaDeseada son opcionales (ERP-330); si vienen, se validan igual.
  const opcionales = body.ramo === "automotor";
  if (body.coberturaDeseada !== undefined || !opcionales) {
    if (typeof body.coberturaDeseada !== "string" || !COBERTURAS.has(body.coberturaDeseada)) return false;
  }
  if (body.conductor !== undefined || !opcionales) {
    if (!conductorValido(body.conductor)) return false;
  }
  if (body.ramo === "automotor" && !vehiculoValido(body.vehiculo)) return false;
  if (body.vehiculo !== undefined && !vehiculoValido(body.vehiculo)) return false;
  if (body.inmueble !== undefined && !inmuebleValido(body.inmueble)) return false;
  if (!opcionalesValidos(body)) return false;
  return true;
}

export function aclsAutomotorPorDefecto(http: HttpClient): ProvMercantilAndinaACL[] {
  return [new ProvMercantilAndinaACL(http)];
}

export function orquestadorMercantil(http: HttpClient): Orquestador {
  return new Orquestador(aclsAutomotorPorDefecto(http), TIEMPO_ESPERA_MERCANTIL_MS);
}

function servicioPorDefecto(): CotizarPuerto {
  const baseUrl = Deno.env.get("MERCANTIL_API_BASE") ?? "";
  const http = new HttpClient(baseUrl, getOrCreateCB("prov_mercantil_andina"));
  return new ServicioCotizacion(null, orquestadorMercantil(http));
}

export async function handleCotizar(
  req: Request,
  deps: HandleCotizarDeps = {}
): Promise<Response> {
  if (req.method !== "POST") {
    return errorDe(405, "METODO_NO_PERMITIDO", { allow: "POST" });
  }

  // ADR-006: se autentica antes de leer el cuerpo, que lleva datos personales.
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorDe(400, "BODY_INVALIDO");
  }

  if (!solicitudValida(body)) {
    return errorDe(400, "SOLICITUD_INVALIDA");
  }

  const servicio = deps.servicio ?? servicioPorDefecto();
  const cotizaciones = await servicio.cotizar(body);
  return json(200, cotizaciones);
}
