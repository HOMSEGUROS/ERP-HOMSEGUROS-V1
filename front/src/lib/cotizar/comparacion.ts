import type { PlanCotizado, ResultadoHub } from "./hub";
import { COMPANIAS_CONSULTADAS, nombreCompania } from "./resultado";

// Qué muestra «Comparar primas» (spec ERP-104, 4). Es puro: la pantalla lee los estados de acá y no los decide.

export type EstadoTarjeta = "listo" | "no_disponible" | "sin_respuesta" | "no_cotiza";

export interface PlanComparable {
  // `<proveedorId>:<posición en resultado.planes>` (SUP-12). `PlanCotizado` no tiene id.
  clave: string;
  // El texto del plan tal cual llega (PA-3).
  cobertura: string;
  prima: number;
  moneda: PlanCotizado["moneda"];
}

export interface TarjetaCompania {
  proveedorId: string;
  nombre: string;
  estado: EstadoTarjeta;
  // Vacío salvo en «listo».
  planes: PlanComparable[];
  // Solo en «no_cotiza».
  motivo?: string;
}

export type VistaComparacion =
  | { tipo: "cargando"; companias: string[] }
  | { tipo: "comparacion"; tarjetas: TarjetaCompania[]; ningunaCotiza: boolean };

// Un plan marcado, con la compañía que lo cotizó.
export interface PlanElegido extends PlanComparable {
  proveedorId: string;
  compania: string;
}

// Las cotizaciones vencen a los 30 minutos de la consulta, en todas las compañías (SUP-2).
export const VIGENCIA_COTIZACION_MS = 30 * 60 * 1000;

// Errores del hub que no son «no disponible». Los textos son los del orquestador y del ACL de Mercantil.
// Cualquier otro error, incluidos «proveedor no disponible», «No disponible» y «aborted», es «no_disponible» (SUP-6).
const ESTADO_POR_ERROR: Record<string, "sin_respuesta" | "no_cotiza"> = {
  "sin respuesta del proveedor": "sin_respuesta",
  // El PAS los corrige con «Volver», no reintentando (SUP-5, PA-9).
  "ramo no soportado por el proveedor": "no_cotiza",
  "vehículo no encontrado": "no_cotiza",
  "falta el código postal": "no_cotiza",
  "falta la localidad": "no_cotiza",
  "localidad no encontrada": "no_cotiza",
  "compañía no habilitada": "no_cotiza",
  "falta el documento del conductor": "no_cotiza",
  "falta el valor del vehículo": "no_cotiza",
};

// Se puede marcar: sin error, con precio y no estimado (RN-5, RN-14).
function esComparable(plan: PlanCotizado): boolean {
  return plan.error === undefined && !plan.estimado && plan.prima > 0;
}

// Los planes marcables de la respuesta, con su clave, en el orden en que llegaron.
function planesComparables(resultado: ResultadoHub | undefined): PlanElegido[] {
  if (resultado?.tipo !== "ok") return [];
  return resultado.planes.flatMap((plan, posicion) =>
    esComparable(plan)
      ? [
          {
            clave: `${plan.proveedorId}:${posicion}`,
            cobertura: plan.cobertura,
            prima: plan.prima,
            moneda: plan.moneda,
            proveedorId: plan.proveedorId,
            compania: nombreCompania(plan.proveedorId),
          },
        ]
      : [],
  );
}

function tarjetaSinPlanes(proveedorId: string, estado: EstadoTarjeta, motivo?: string): TarjetaCompania {
  const tarjeta: TarjetaCompania = { proveedorId, nombre: nombreCompania(proveedorId), estado, planes: [] };
  return motivo === undefined ? tarjeta : { ...tarjeta, motivo };
}

// Una compañía sin ningún plan marcable. «Sin respuesta» gana a «No cotiza», y los dos a «No disponible».
function tarjetaConFalla(proveedorId: string, planes: PlanCotizado[], sinInfoauto: boolean): TarjetaCompania {
  const estados = planes.map((p) => (p.error === undefined ? undefined : ESTADO_POR_ERROR[p.error]));
  if (estados.includes("sin_respuesta")) return tarjetaSinPlanes(proveedorId, "sin_respuesta");
  const noCotiza = planes.find((_, i) => estados[i] === "no_cotiza");
  if (noCotiza?.error && proveedorId === "prov_sancor_seguros") {
    const motivos: Record<string, string> = {
      "compañía no habilitada": "Compañía no habilitada.",
      "falta el documento del conductor": "Falta el DNI del conductor.",
      "falta el valor del vehículo": "Falta el valor del vehículo.",
      "vehículo no encontrado": sinInfoauto ? "Elegí una versión del catálogo." : "Vehículo no encontrado.",
    };
    return tarjetaSinPlanes(proveedorId, "no_cotiza", motivos[noCotiza.error] ?? noCotiza.error);
  }
  if (noCotiza) return tarjetaSinPlanes(proveedorId, "no_cotiza", noCotiza.error);
  return tarjetaSinPlanes(proveedorId, "no_disponible");
}

// Una tarjeta por compañía, en el orden en que aparece por primera vez en la respuesta (SUP-7).
function tarjetasDeLaRespuesta(planes: PlanCotizado[], sinInfoauto: boolean): TarjetaCompania[] {
  const comparables = planesComparables({ tipo: "ok", planes });
  const grupos = new Map<string, PlanCotizado[]>();
  for (const plan of planes) grupos.set(plan.proveedorId, [...(grupos.get(plan.proveedorId) ?? []), plan]);
  return [...grupos].map(([proveedorId, delGrupo]): TarjetaCompania => {
    const listos = comparables
      .filter((p) => p.proveedorId === proveedorId)
      .map(({ clave, cobertura, prima, moneda }) => ({ clave, cobertura, prima, moneda }));
    if (listos.length === 0) return tarjetaConFalla(proveedorId, delGrupo, sinInfoauto);
    return { proveedorId, nombre: nombreCompania(proveedorId), estado: "listo", planes: listos };
  });
}

// Sin respuesta de ninguna compañía, se muestran las consultadas con el mismo estado (SUP-13, PA-4).
function tarjetasConsultadas(estado: EstadoTarjeta): TarjetaCompania[] {
  return COMPANIAS_CONSULTADAS.map((proveedorId) => tarjetaSinPlanes(proveedorId, estado));
}

function tarjetasDe(resultado: ResultadoHub, sinInfoauto: boolean): TarjetaCompania[] {
  switch (resultado.tipo) {
    case "ok":
      return resultado.planes.length === 0 ? tarjetasConsultadas("no_disponible") : tarjetasDeLaRespuesta(resultado.planes, sinInfoauto);
    case "timeout":
      return tarjetasConsultadas("sin_respuesta");
    case "sin_conexion":
    case "error_hub":
      return tarjetasConsultadas("no_disponible");
  }
}

export function vistaDeComparacion(resultado?: ResultadoHub, sinInfoauto = false): VistaComparacion {
  if (resultado === undefined) return { tipo: "cargando", companias: [...COMPANIAS_CONSULTADAS] };
  const tarjetas = tarjetasDe(resultado, sinInfoauto);
  return { tipo: "comparacion", tarjetas, ningunaCotiza: tarjetas.every((t) => t.estado !== "listo") };
}

// Los planes marcados que se pueden marcar, en el orden de la respuesta. Una clave que no es de un plan «Listo» se ignora.
export function planesElegidos(resultado: ResultadoHub | undefined, seleccion: readonly string[] = []): PlanElegido[] {
  return planesComparables(resultado).filter((p) => seleccion.includes(p.clave));
}

// Redondea a 2 decimales como `round(numeric, 2)` de Postgres, que sube la mitad (1.005 pasa a 1.01).
// `Math.round(x * 100) / 100` no sirve: 1.005 * 100 da 100.49999999999999 y quedaría en 1.00. Con
// `toPrecision(15)` se descarta ese error de coma flotante antes de redondear. Las primas son positivas.
export function redondearPrima(prima: number): number {
  return Math.round(Number((prima * 100).toPrecision(15))) / 100;
}

// La posición de la menor prima, comparada ya redondeada (RN-8). Con empate, la primera. -1 sin primas.
export function posicionDestacada(primas: readonly number[]): number {
  if (primas.length === 0) return -1;
  const redondeadas = primas.map(redondearPrima);
  return redondeadas.indexOf(Math.min(...redondeadas));
}

// La clave del plan marcado más barato (RN-8). Con empate, el primero de la respuesta. null sin marcados.
// Compara `prima` redondeada a 2 decimales, sin convertir moneda: hoy todas son en pesos (SUP-16).
export function destacada(resultado: ResultadoHub | undefined, seleccion: readonly string[] = []): string | null {
  const elegidos = planesElegidos(resultado, seleccion);
  const posicion = posicionDestacada(elegidos.map((p) => p.prima));
  return posicion === -1 ? null : elegidos[posicion].clave;
}

export function vigente(consultadaEn: number, ahora: number): boolean {
  return ahora - consultadaEn < VIGENCIA_COTIZACION_MS;
}

// Lo que `alEntrar` lee del estado. `EstadoCotizacion` encaja en este tipo.
export interface EstadoAlEntrar {
  resultado?: ResultadoHub;
  consultadaEn?: number;
}

export type AccionAlEntrar = "consultar" | "mostrar" | "caducado";

// Qué hace la pantalla al entrar (spec 4.1, paso 3). Un resultado sin `consultadaEn` no se sabe de cuándo es: se trata como vencido.
// Una falla de la consulta entera (`timeout`, `sin_conexion`, `error_hub`) no es una cotización y no se guarda 30 minutos: se consulta de nuevo (SUP-18).
export function alEntrar(estado: EstadoAlEntrar, ahora: number): AccionAlEntrar {
  if (estado.resultado?.tipo !== "ok") return "consultar";
  return estado.consultadaEn !== undefined && vigente(estado.consultadaEn, ahora) ? "mostrar" : "caducado";
}
