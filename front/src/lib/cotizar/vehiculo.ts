// Vehículo de la cotización y sus validaciones (spec ERP-101, 4 y 4.2).
// Módulo puro: la validación ocurre una sola vez, en el formulario, que es
// donde entra el dato. El estado de la cotización recibe un vehículo ya válido.

import type { VersionVehiculo } from "./catalogo";
import type { VehiculoDecodificado } from "./decodificador";

export const USOS = ["particular", "comercial"] as const;
export type UsoVehiculo = (typeof USOS)[number];

export interface VehiculoCotizacion {
  // Normalizada: mayúsculas y sin espacios en los bordes.
  patente: string;
  // Código y descripción elegidos del catálogo InfoAuto (ERP-333).
  infoauto?: number;
  nombre?: string;
  marca?: string;
  // "Modelo/línea" del CU-17.
  modelo?: string;
  anio: number;
  codigoPostal: string;
  // La necesita Mercantil para cotizar (ERP-329). Texto libre, sin tildes forzadas.
  localidad: string;
  uso: UsoVehiculo;
  gnc: boolean;
  ceroKm: boolean;
  // En pesos. Opcional: la aseguradora la determina según InfoAuto (ERP-333, PA-3).
  sumaAsegurada?: number;
}

// Lo que el PAS escribe: todo texto hasta que se valida.
export interface DatosFormularioVehiculo {
  patente: string;
  version?: VersionVehiculo | null;
  marca: string;
  modelo: string;
  anio: string;
  codigoPostal: string;
  localidad: string;
  sumaAsegurada: string;
}

export type CampoVehiculo =
  | "patente"
  | "vehiculo"
  | "marca"
  | "modelo"
  | "anio"
  | "codigoPostal"
  | "localidad"
  | "sumaAsegurada";
export type ErroresVehiculo = Partial<Record<CampoVehiculo, string>>;

export const ANIO_MINIMO = 1980;
export const INFOAUTO_MAXIMO = 999_999_999;
// Tope que acepta `POST /cotizar` (MAX_LOCALIDAD en el hub).
export const LOCALIDAD_MAXIMA = 100;

const PATENTE_VIEJA = /^[A-Z]{3}\d{3}$/;
const PATENTE_MERCOSUR = /^[A-Z]{2}\d{3}[A-Z]{2}$/;
const SOLO_DIGITOS = /^\d+$/;

export function esInfoautoValido(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isInteger(valor) && valor > 0 && valor <= INFOAUTO_MAXIMO;
}

export function esVersionValida(version: VersionVehiculo | null | undefined): version is VersionVehiculo {
  return (
    version != null &&
    esInfoautoValido(version.infoauto) &&
    typeof version.nombre === "string" &&
    version.nombre.trim() !== ""
  );
}

export function normalizarPatente(patente: string): string {
  return patente.trim().toUpperCase();
}

export function esPatenteValida(patente: string): boolean {
  const normalizada = normalizarPatente(patente);
  return PATENTE_VIEJA.test(normalizada) || PATENTE_MERCOSUR.test(normalizada);
}

// `anioActual` entra por parámetro para que el test no dependa del reloj.
export function validarVehiculo(datos: DatosFormularioVehiculo, anioActual: number): ErroresVehiculo {
  const errores: ErroresVehiculo = {};

  if (!esPatenteValida(datos.patente)) errores.patente = "La patente no tiene un formato válido";

  if (datos.version !== undefined) {
    if (!esVersionValida(datos.version)) errores.vehiculo = "Elegí un vehículo de la lista";
  } else {
    if (datos.marca.trim() === "") errores.marca = "Campo obligatorio";
    if (datos.modelo.trim() === "") errores.modelo = "Campo obligatorio";
  }

  const anioMaximo = anioActual + 1;
  const anio = datos.anio.trim();
  if (!/^\d{4}$/.test(anio) || Number(anio) < ANIO_MINIMO || Number(anio) > anioMaximo) {
    errores.anio = `Ingresá un año de 4 números entre ${ANIO_MINIMO} y ${anioMaximo}`;
  }

  if (!/^\d{4}$/.test(datos.codigoPostal.trim())) {
    errores.codigoPostal = "El código postal debe tener 4 números";
  }

  if (datos.localidad.trim() === "") errores.localidad = "Campo obligatorio";

  return errores;
}

// Lo que el formulario del vehículo guarda además de la patente.
export interface ValoresFormularioVehiculo extends Omit<DatosFormularioVehiculo, "patente"> {
  textoBusqueda?: string;
  uso: UsoVehiculo;
  gnc: boolean;
  ceroKm: boolean;
}

export type ResultadoFormularioVehiculo =
  | { tipo: "invalido"; errores: ErroresVehiculo }
  | { tipo: "valido"; vehiculo: VehiculoCotizacion };

// Lo que pasa al tocar «Calcular cotización» (CU-17 paso 6): valida todos los
// campos a la vez y, con todo válido, arma el vehículo que se guarda en la
// cotización. No consulta a ninguna compañía (RN-7).
export function resolverFormularioVehiculo(
  patente: string,
  valores: ValoresFormularioVehiculo,
  anioActual: number,
): ResultadoFormularioVehiculo {
  const errores = validarVehiculo({ ...valores, patente }, anioActual);
  if (Object.keys(errores).length > 0) return { tipo: "invalido", errores };

  const sumaTexto = valores.sumaAsegurada.trim();
  const sumaNumero = SOLO_DIGITOS.test(sumaTexto) ? Number(sumaTexto) : 0;
  const sumaAsegurada = sumaNumero > 0 && Number.isSafeInteger(sumaNumero) ? sumaNumero : undefined;

  const identidad = esVersionValida(valores.version)
    ? { infoauto: valores.version.infoauto, nombre: valores.version.nombre.trim() }
    : { marca: valores.marca.trim(), modelo: valores.modelo.trim() };

  return {
    tipo: "valido",
    vehiculo: {
      patente: normalizarPatente(patente),
      ...identidad,
      anio: Number(valores.anio.trim()),
      codigoPostal: valores.codigoPostal.trim(),
      localidad: valores.localidad.trim(),
      uso: valores.uso,
      gnc: valores.gnc,
      ceroKm: valores.ceroKm,
      ...(sumaAsegurada !== undefined ? { sumaAsegurada } : {}),
    },
  };
}

// Qué pasa con el formulario al confirmar una patente (CU-17 SUP_2). La patente
// identifica al vehículo real, así que si cambió y la nueva decodifica, marca,
// modelo/línea y año se pisan siempre con lo decodificado: no se mezclan datos de
// dos autos. Si no decodifica, o si el PAS confirmó la misma patente, no se toca
// nada (lo ya corregido se conserva). Código postal, localidad, uso, GNC, 0 km
// y suma asegurada no se tocan nunca.
export function fusionarDecodificado(
  valores: ValoresFormularioVehiculo,
  decodificado: VehiculoDecodificado | null,
  patenteCambio: boolean,
): ValoresFormularioVehiculo {
  if (!decodificado || !patenteCambio) return valores;
  return {
    ...valores,
    ...(valores.version !== undefined ? { version: null, sumaAsegurada: "" } : {}),
    textoBusqueda: `${decodificado.marca} ${decodificado.modelo}`.trim(),
    marca: decodificado.marca,
    modelo: decodificado.modelo,
    anio: String(decodificado.anio),
  };
}

// Cómo se nombran los usos en pantalla (formulario y resumen).
export const NOMBRE_USO: Record<UsoVehiculo, string> = { particular: "Particular", comercial: "Comercial" };

// «$ 18.400.000»: puntos de miles, como en el resumen de Figma. Sin Intl para no
// depender de los datos de idioma de cada entorno.
export function formatearSumaAsegurada(suma: number): string {
  return `$ ${String(suma).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}
