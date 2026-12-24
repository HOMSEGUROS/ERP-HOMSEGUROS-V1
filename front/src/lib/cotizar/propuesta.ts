// Modelo puro de la propuesta (spec ERP-95, 4.3): qué se le muestra al cliente, cómo se rotulan las
// opciones y cómo se lee, en el servidor, lo que mandó el navegador. Sin React, sin base y sin red.

import { fechaHoyArgentina, formatFecha } from "../pendientes/format";
import { esComparable, planesElegidos, posicionDestacada } from "./comparacion";
import type { ClienteCotizacion, EstadoCotizacion } from "./estado";
import type { PlanCotizado } from "./hub";
import { formatearPrima, nombreCompania, redondearPrima } from "./resultado";
import { formatearSumaAsegurada, NOMBRE_USO, normalizarDniConductor, type VehiculoCotizacion } from "./vehiculo";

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
  // Valor de referencia del vehículo, igual en todas las opciones: no lo informó la compañía (RN-18).
  // null se muestra como «No informada».
  sumaEstimada: number | null;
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
  // ISO. La misma hora que dice el PDF.
  generadaEn: string;
  nombreArchivo: string;
  // Lo que quedó en el PDF. La pantalla lo lee de acá y no de la selección: el PAS puede volver atrás y
  // cambiarla después de generar.
  cliente: string;
  vehiculo: string;
  cantidadOpciones: number;
  companiaDestacada: string;
}

export interface Precio {
  prima: number;
  moneda: PlanCotizado["moneda"];
}

// Un plan elegido que ya no cuesta lo mismo (RN-7). Sin `ahora`, la compañía ya no lo ofrece.
export interface CambioDePrecio {
  proveedorId: string;
  cobertura: string;
  antes: Precio;
  ahora?: Precio;
}

// Lo que responde `generarPropuestaAccion`.
export type RespuestaGenerar =
  | { tipo: "ok"; propuesta: PropuestaGenerada }
  | { tipo: "cambiaron"; planes: PlanCotizado[]; cambios: CambioDePrecio[] }
  | { tipo: "error" };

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
  sumaEstimada: number | null,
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
      sumaEstimada,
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
      opciones: opcionesDePlanes(elegidos, vehiculo.sumaAsegurada ?? null),
      cotizadaEn: consultadaEn,
      comentario: comentario.comentario,
    },
  };
}

function mismoPrecio(a: Precio, b: Precio): boolean {
  return a.moneda === b.moneda && redondearPrima(a.prima) === redondearPrima(b.prima);
}

export interface ComparacionDePrecios {
  // Los planes nuevos que corresponden a los elegidos, en el orden en que se eligieron.
  planes: PlanCotizado[];
  // Sus claves en la respuesta nueva, para dejar la selección al día.
  seleccion: string[];
  cambios: CambioDePrecio[];
}

// Busca cada plan elegido en una respuesta nueva, por compañía y cobertura (RN-7). `PlanCotizado` no tiene
// id y una compañía puede repetir el texto de la cobertura: primero se emparejan los que cuestan igual, así un
// plan sin cambios no aparece como cambiado, y después el resto en el orden de la respuesta.
export function compararPrecios(elegidos: readonly PlanCotizado[], nuevos: readonly PlanCotizado[]): ComparacionDePrecios {
  const usados = new Set<number>();
  const buscar = (elegido: PlanCotizado, igualPrecio: boolean): number => {
    // Con la cobertura repetida nada más distingue un plan de otro: se toma el de precio más cercano.
    const distancia = (n: PlanCotizado) => (n.moneda === elegido.moneda ? Math.abs(n.prima - elegido.prima) : Infinity);
    let posicion = -1;
    nuevos.forEach((n, i) => {
      if (usados.has(i) || !esComparable(n) || n.proveedorId !== elegido.proveedorId || n.cobertura !== elegido.cobertura) return;
      if (igualPrecio && !mismoPrecio(n, elegido)) return;
      if (posicion === -1 || distancia(n) < distancia(nuevos[posicion])) posicion = i;
    });
    if (posicion !== -1) usados.add(posicion);
    return posicion;
  };
  const iguales = elegidos.map((e) => buscar(e, true));
  const posiciones = elegidos.map((e, i) => (iguales[i] === -1 ? buscar(e, false) : iguales[i]));

  const encontradas = posiciones.filter((p) => p !== -1);
  return {
    planes: encontradas.map((p) => nuevos[p]),
    seleccion: encontradas.map((p) => `${nuevos[p].proveedorId}:${p}`),
    cambios: elegidos.flatMap(({ proveedorId, cobertura, prima, moneda }, i): CambioDePrecio[] => {
      if (iguales[i] !== -1) return [];
      const cambio = { proveedorId, cobertura, antes: { prima, moneda } };
      if (posiciones[i] === -1) return [cambio];
      const ahora = nuevos[posiciones[i]];
      return [{ ...cambio, ahora: { prima: ahora.prima, moneda: ahora.moneda } }];
    }),
  };
}

// Los planes marcados, completos y en el orden de la respuesta: es lo que se manda a generar.
export function planesMarcados({ resultado, seleccion }: Pick<EstadoCotizacion, "resultado" | "seleccion">): PlanCotizado[] {
  if (resultado?.tipo !== "ok") return [];
  const claves = new Set(planesElegidos(resultado, seleccion).map((p) => p.clave));
  return resultado.planes.filter((p, i) => claves.has(`${p.proveedorId}:${i}`));
}

// «Mercantil Andina · Terceros completo: antes $ 48.900, ahora $ 46.800» (A6).
export function textoCambio({ proveedorId, cobertura, antes, ahora }: CambioDePrecio): string {
  // Espacio duro: el signo no queda en un renglón y el importe en el siguiente.
  const importe = ({ prima, moneda }: Precio) => formatearPrima(prima, moneda).replace(" ", "\u00a0");
  const plan = `${nombreCompania(proveedorId)} · ${cobertura}`;
  if (!ahora) return `${plan}: ya no está disponible`;
  return `${plan}: antes ${importe(antes)}, ahora ${importe(ahora)}`;
}

// «Propuesta María Fernández.pdf», sin el documento del cliente (SUP-13).
export function nombreDelArchivo(cliente: string): string {
  return `Propuesta ${cliente.trim()}.pdf`;
}

// Textos del resumen. El PDF usa los mismos, así el PAS revisa lo que después lee el cliente.

export const TEXTO_ROTULO: Record<Rotulo, string> = { destacada: "Opción destacada", alternativa: "Alternativa" };

// «DNI 30.123.456». Solo el DNI lleva puntos; un CUIT u otro documento se muestra como se cargó.
export function textoDocumento({ tipoDocumento, numeroDocumento }: ClienteCotizacion): string {
  const conPuntos = tipoDocumento === "DNI" && /^\d+$/.test(numeroDocumento);
  return `${tipoDocumento} ${conPuntos ? numeroDocumento.replace(/\B(?=(\d{3})+$)/g, ".") : numeroDocumento}`;
}

// «Volkswagen Gol Trend 1.6 · 2019». El vehículo trae `nombre` si salió del catálogo, o marca y modelo si no.
export function textoVehiculo({ nombre, marca, modelo, anio }: VehiculoCotizacion): string {
  return [nombre ?? [marca, modelo].filter(Boolean).join(" "), anio].filter(Boolean).join(" · ");
}

export function textoUsoYLugar({ uso, codigoPostal, localidad }: VehiculoCotizacion): string {
  return `Uso ${NOMBRE_USO[uso].toLowerCase()} · CP ${codigoPostal}, ${localidad}`;
}

// Sin valor de referencia no se inventa uno (RN-18).
export function textoSumaEstimada(suma: number | null): string {
  return suma === null ? "No informada" : formatearSumaAsegurada(suma);
}

// Hora y fecha de Argentina, sin depender de la zona del dispositivo ni del servidor (SUP-3).
export function textoHora(ms: number): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(ms);
}

export function textoFecha(ms: number): string {
  return formatFecha(fechaHoyArgentina(new Date(ms)));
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
  // Solo para repetir la consulta. No entra al resumen, al PDF ni a la persistencia (ERP-342 CA-7).
  dniConductor?: string;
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
  const { cotizacionId, cliente, vehiculo, planes, consultadaEn, comentario, dniConductor } = entrada;
  if (!textoOpcional(cotizacionId)) return null;
  if (typeof consultadaEn !== "number" || !Number.isFinite(consultadaEn)) return null;
  if (comentario !== undefined && typeof comentario !== "string") return null;
  if (!Array.isArray(planes) || planes.length < 1 || planes.length > MAX_OPCIONES) return null;

  const clienteLeido = leerCliente(cliente);
  const comentarioLeido = validarComentario(comentario ?? "");
  const dniLeido = normalizarDniConductor(dniConductor);
  if (!clienteLeido || !comentarioLeido.ok || dniLeido === null) return null;
  const planesLeidos = planes.map(leerPlan);
  if (planesLeidos.some((p) => p === null)) return null;

  return {
    ...(cotizacionId === undefined ? {} : { cotizacionId }),
    cliente: clienteLeido,
    vehiculo,
    planes: planesLeidos as PlanCotizado[],
    consultadaEn,
    comentario: comentarioLeido.comentario,
    ...(dniLeido === undefined ? {} : { dniConductor: dniLeido }),
  };
}
