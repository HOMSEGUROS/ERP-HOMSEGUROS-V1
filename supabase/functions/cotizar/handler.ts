// Handler HTTP: validación DTO (ADR-007) + un ServicioCotizacion por request.
// Envelope ADR-005. El flujo de cotización no usa Not Implemented.

import {
  CotizacionCanonica,
  IProveedorACL,
  SolicitudCotizacion,
  VehiculoSolicitud,
} from "../_shared/types.ts";
import { getOrCreateCB } from "../_shared/circuitBreaker.ts";
import { HttpClient } from "../_shared/httpClient.ts";
import { type Convenios, resolverConvenios } from "./codigos_productor.ts";
import { ProvSancorSegurosACL } from "./acl/mappers/prov_sancor_seguros.ts";
import { Orquestador, resultadoRechazado } from "./orquestador.ts";
import { ServicioCotizacion } from "./servicio.ts";
import { ProvMercantilAndinaACL } from "./acl/mappers/prov_mercantil_andina.ts";
import { Autenticador, autenticadorPorDefecto } from "../_shared/auth.ts";

const RAMOS = new Set(["automotor", "hogar"]);
const COBERTURAS = new Set(["terceros", "terceros_completo", "todo_riesgo"]);
const TIPOS_PROPIEDAD = new Set(["casa", "departamento", "consorcio", "comercio"]);
const USOS = new Set(["particular", "comercial"]);
const MAX_LOCALIDAD = 100;
// ADR-018. Un solo plazo para ambas compañías.
export const TIEMPO_ESPERA_AUTOMOTOR_MS = 25_000;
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
  resolver?: typeof resolverConvenios;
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

function conductorValido(valor: unknown, automotor: boolean): boolean {
  if (!esRegistro(valor) || !clavesPermitidas(valor, ["dni", "fechaNacimiento"])) return false;
  if (!automotor) return esTexto(valor.dni) && esTexto(valor.fechaNacimiento);
  return esTexto(valor.dni) && /^\d{7,8}$/.test(valor.dni) &&
    (valor.fechaNacimiento === undefined || esTexto(valor.fechaNacimiento));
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
  // En automotor, conductor y coberturaDeseada son opcionales (ERP-330 y ERP-342).
  const opcionales = body.ramo === "automotor";
  if (body.coberturaDeseada !== undefined || !opcionales) {
    if (typeof body.coberturaDeseada !== "string" || !COBERTURAS.has(body.coberturaDeseada)) return false;
  }
  if (body.conductor !== undefined || !opcionales) {
    if (!conductorValido(body.conductor, opcionales)) return false;
  }
  if (body.ramo === "automotor" && !vehiculoValido(body.vehiculo)) return false;
  if (body.vehiculo !== undefined && !vehiculoValido(body.vehiculo)) return false;
  if (body.inmueble !== undefined && !inmuebleValido(body.inmueble)) return false;
  if (!opcionalesValidos(body)) return false;
  return true;
}

function noDisponible(proveedorId: string, error: string): IProveedorACL {
  return {
    proveedorId,
    cotizar: () => Promise.resolve([resultadoRechazado(proveedorId, error)]),
  };
}

export function aclsAutomotorPorDefecto(convenios: Convenios): IProveedorACL[] {
  const mercantil = "prov_mercantil_andina";
  const sancor = "prov_sancor_seguros";
  const m = convenios[mercantil];
  const s = convenios[sancor];
  const baseM = Deno.env.get("MERCANTIL_API_BASE");
  const baseS = Deno.env.get("SANCOR_API_BASE");
  const sinConvenio = "compañía no habilitada";
  const invalido = "proveedor no disponible";
  const acls: IProveedorACL[] = [];
  if (m === undefined) {
    acls.push(noDisponible(mercantil, sinConvenio));
  } else if (!m || !baseM || typeof m.productor !== "string" || !/^\d{5}$/.test(m.productor) || !Number(m.productor)) {
    acls.push(noDisponible(mercantil, invalido));
  } else {
    acls.push(new ProvMercantilAndinaACL(
      new HttpClient(baseM, getOrCreateCB(mercantil)),
      { productorId: Number(m.productor) },
    ));
  }

  if (s === undefined) {
    acls.push(noDisponible(sancor, sinConvenio));
  } else if (
    !s || !baseS || typeof s.productor !== "string" || !/^\d{6}$/.test(s.productor) ||
    typeof s.organizador !== "string" || !/^\d+$/.test(s.organizador) ||
    Deno.env.get("SANCOR_CUOTA_VERIFICADA") !== "true"
  ) {
    acls.push(noDisponible(sancor, invalido));
  } else {
    acls.push(new ProvSancorSegurosACL(
      new HttpClient(baseS, getOrCreateCB(sancor)),
      { productorId: Number(s.productor), organizadorId: Number(s.organizador) },
    ));
  }
  return acls;
}

export function orquestadorAutomotor(convenios: Convenios): Orquestador {
  return new Orquestador(aclsAutomotorPorDefecto(convenios), TIEMPO_ESPERA_AUTOMOTOR_MS);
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

  let servicio = deps.servicio;
  if (!servicio) {
    if (body.ramo !== "automotor") {
      return json(200, [resultadoRechazado("prov_mercantil_andina", "ramo no soportado por el proveedor")]);
    }
    let convenios: Convenios;
    try {
      convenios = await (deps.resolver ?? resolverConvenios)(req, acceso.usuarioId);
    } catch {
      return errorDe(503, "CONVENIOS_NO_DISPONIBLES");
    }
    servicio = new ServicioCotizacion(null, orquestadorAutomotor(convenios));
  }
  const cotizaciones = await servicio.cotizar(body);
  return json(200, cotizaciones);
}
