// Modelo puro de la propuesta (spec ERP-95, 4.3): qué se le muestra al cliente, cómo se rotulan las
// opciones y cómo se lee, en el servidor, lo que mandó el navegador. Sin React, sin base y sin red.

import { planesElegidos, posicionDestacada, redondearPrima } from "./comparacion";
import type { ClienteCotizacion, EstadoCotizacion } from "./estado";
import type { PlanCotizado } from "./hub";
import { nombreCompania } from "./resultado";
import type { VehiculoCotizacion } from "./vehiculo";

// Tope del comentario del PAS (RN-16, SUP-1).
export const MAX_COMENTARIO = 500;
// Tope de combinaciones por propuesta. Lo repite `registrar_propuesta`.
export const MAX_OPCIONES = 50;

export type Rotulo = "destacada" | "alternativa";

export interface OpcionPropuesta {
  proveedorId: string;
  compania: string;
  // El texto del plan tal cual llega (ERP-104 PA-3).
  cobertura: string;
  // Precio por mes, redondeado a 2 decimales (SUP-4).
  prima: number;
  moneda: PlanCotizado["moneda"];
  rotulo: Rotulo;
}

export interface ResumenPropuesta {
  ramo: "automotor";
  cliente: ClienteCotizacion;
  vehiculo: VehiculoCotizacion;
  // La destacada primero, el resto en el orden de la respuesta.
  opciones: OpcionPropuesta[];
  // Cuándo se consultaron los precios, en ms desde epoch.
  cotizadaEn: number;
  // Recortado. Vacío pasa a null. Uno más largo que el tope no llega acá: `resumenDePropuesta` falla.
  comentario: string | null;
}

export interface PropuestaGenerada {
  id: string;
  cotizacionId: string;
  // ISO.
  generadaEn: string;
  nombreArchivo: string;
}

export type ResultadoComentario = { ok: true; comentario: string | null } | { ok: false };

// Cuenta `texto.length`, como el contador de la pantalla. Un texto solo con espacios es null.
export function validarComentario(texto: string): ResultadoComentario {
  if (texto.length > MAX_COMENTARIO) return { ok: false };
  const recortado = texto.trim();
  return { ok: true, comentario: recortado === "" ? null : recortado };
}

// «Destacada» es la de menor prima. Con empate gana la primera (ERP-104 RN-8). Usa la misma regla que
// `destacada()` de `comparacion.ts`, que compara las primas redondeadas, como `registrar_propuesta`.
export function rotulos(opciones: readonly { prima: number }[]): Rotulo[] {
  const menor = posicionDestacada(opciones.map((o) => o.prima));
  return opciones.map((_, i) => (i === menor ? "destacada" : "alternativa"));
}

export function opcionesDePlanes(
  planes: readonly Pick<PlanCotizado, "proveedorId" | "cobertura" | "prima" | "moneda">[],
): OpcionPropuesta[] {
  const marcas = rotulos(planes);
  const opciones = planes.map(
    (p, i): OpcionPropuesta => ({
      proveedorId: p.proveedorId,
      compania: nombreCompania(p.proveedorId),
      cobertura: p.cobertura,
      prima: redondearPrima(p.prima),
      moneda: p.moneda,
      rotulo: marcas[i],
    }),
  );
  const destacada = opciones.findIndex((o) => o.rotulo === "destacada");
  return destacada <= 0 ? opciones : [opciones[destacada], ...opciones.slice(0, destacada), ...opciones.slice(destacada + 1)];
}

// Por qué no hay resumen: falta algún dato (RN-1) o el comentario pasa el tope (RN-16). Quien lo llama
// no puede confundir un comentario inválido con uno vacío.
export type ResultadoResumen =
  | { ok: true; resumen: ResumenPropuesta }
  | { ok: false; motivo: "incompleta" | "comentario_largo" };

// El resumen que muestra la pantalla y que se vuelca en el PDF. Falla con `incompleta` si falta cliente,
// vehículo, la hora de la consulta o algún plan elegido (RN-1), y con `comentario_largo` si el comentario
// pasa el tope. Valida el comentario acá para que ningún llamador pueda olvidarlo.
export function resumenDePropuesta(
  estado: Pick<EstadoCotizacion, "cliente" | "vehiculo" | "resultado" | "seleccion" | "consultadaEn" | "comentario">,
): ResultadoResumen {
  const { cliente, vehiculo, consultadaEn } = estado;
  if (!cliente || !vehiculo || consultadaEn === undefined) return { ok: false, motivo: "incompleta" };
  const elegidos = planesElegidos(estado.resultado, estado.seleccion);
  if (elegidos.length === 0) return { ok: false, motivo: "incompleta" };
  const comentario = validarComentario(estado.comentario ?? "");
  if (!comentario.ok) return { ok: false, motivo: "comentario_largo" };
  return {
    ok: true,
    resumen: {
      ramo: "automotor",
      cliente,
      vehiculo,
      opciones: opcionesDePlanes(elegidos),
      cotizadaEn: consultadaEn,
      comentario: comentario.comentario,
    },
  };
}

// Lo que la Server Action recibe del navegador, ya revisado. El vehículo se valida aparte, con
// `vehiculoDesdeEntrada`, porque necesita el año actual.
export interface EntradaPropuesta {
  cotizacionId?: string;
  cliente: ClienteCotizacion;
  vehiculo: unknown;
  planes: PlanCotizado[];
  consultadaEn: number;
  comentario: string | null;
}

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function textoNoVacio(valor: unknown): valor is string {
  return typeof valor === "string" && valor.trim() !== "";
}

function textoOpcional(valor: unknown): valor is string | undefined {
  return valor === undefined || typeof valor === "string";
}

function leerCliente(valor: unknown): ClienteCotizacion | null {
  if (!esRegistro(valor)) return null;
  const { id, nombre, tipoDocumento, numeroDocumento, email, telefono } = valor;
  if (!textoNoVacio(nombre) || !textoNoVacio(tipoDocumento) || !textoNoVacio(numeroDocumento)) return null;
  if (!textoOpcional(id) || !textoOpcional(email) || !textoOpcional(telefono)) return null;
  return {
    ...(id === undefined ? {} : { id }),
    nombre,
    tipoDocumento,
    numeroDocumento,
    ...(email === undefined ? {} : { email }),
    ...(telefono === undefined ? {} : { telefono }),
  };
}

// Solo planes con precio real (RN-10): sin `estimado`, sin `error` y con prima mayor que 0.
function leerPlan(valor: unknown): PlanCotizado | null {
  if (!esRegistro(valor)) return null;
  const { proveedorId, prima, moneda, cobertura, vigenciaDesde, vigenciaHasta, urlDetalle, error, estimado } = valor;
  if (!textoNoVacio(proveedorId) || typeof cobertura !== "string") return null;
  if (typeof prima !== "number" || !Number.isFinite(prima) || redondearPrima(prima) <= 0) return null;
  if (moneda !== "ARS" && moneda !== "USD") return null;
  if (estimado !== false || error !== undefined) return null;
  if (typeof vigenciaDesde !== "string" || typeof vigenciaHasta !== "string") return null;
  if (urlDetalle !== undefined && typeof urlDetalle !== "string") return null;
  return {
    proveedorId,
    prima,
    moneda,
    cobertura,
    vigenciaDesde,
    vigenciaHasta,
    ...(urlDetalle === undefined ? {} : { urlDetalle }),
    estimado: false,
  };
}

// El límite de confianza de `generarPropuestaAccion`: una Server Action se puede invocar sin pasar por la
// pantalla. Devuelve la entrada con solo sus claves, o null si algo no cierra.
export function leerEntradaPropuesta(entrada: unknown): EntradaPropuesta | null {
  if (!esRegistro(entrada)) return null;
  const { cotizacionId, cliente, vehiculo, planes, consultadaEn, comentario } = entrada;
  if (!textoOpcional(cotizacionId)) return null;
  if (typeof consultadaEn !== "number" || !Number.isFinite(consultadaEn)) return null;
  if (comentario !== undefined && typeof comentario !== "string") return null;
  if (!Array.isArray(planes) || planes.length < 1 || planes.length > MAX_OPCIONES) return null;

  const clienteLeido = leerCliente(cliente);
  const comentarioLeido = validarComentario(comentario ?? "");
  if (!clienteLeido || !comentarioLeido.ok) return null;
  const planesLeidos = planes.map(leerPlan);
  if (planesLeidos.some((p) => p === null)) return null;

  return {
    ...(cotizacionId === undefined ? {} : { cotizacionId }),
    cliente: clienteLeido,
    vehiculo,
    planes: planesLeidos as PlanCotizado[],
    consultadaEn,
    comentario: comentarioLeido.comentario,
  };
}
