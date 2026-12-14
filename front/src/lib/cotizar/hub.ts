import type { UsoVehiculo } from "./vehiculo";

// Contrato del front con el hub de cotizaciones (`POST /cotizar`, ERP-330).
// Espeja `SolicitudCotizacion` y `CotizacionCanonica` de `supabase/functions/_shared/types.ts`:
// el front no importa código de las Edge Functions, así que los tipos se repiten acá.

// Vehículo en la solicitud al hub: con infoauto marca y modelo son opcionales; sin él son obligatorios (ERP-333).
export type VehiculoSolicitudHub =
  | { infoauto: number; anio: number; patente: string; marca?: string; modelo?: string }
  | { infoauto?: undefined; marca: string; modelo: string; anio: number; patente: string };

// Lo que el hub acepta para automotor. No lleva `conductor` ni `coberturaDeseada`: son opcionales
// en automotor, el front no los tiene y Mercantil no los usa (ERP-330, PA-1).
export interface SolicitudHub {
  ramo: "automotor";
  vehiculo: VehiculoSolicitudHub;
  codigoPostal: string;
  // Mercantil busca la localidad por nombre, no por código postal (ERP-327).
  localidad: string;
  uso: UsoVehiculo;
  gnc: boolean;
  ceroKm: boolean;
  // En pesos. Opcional: la aseguradora determina el valor desde InfoAuto (ERP-333).
  sumaAsegurada?: number;
}

// Un plan de una compañía. Si la compañía falló, llega con `error` (prima 0 y textos vacíos).
export interface PlanCotizado {
  proveedorId: string;
  prima: number;
  moneda: "ARS" | "USD";
  cobertura: string;
  vigenciaDesde: string;
  vigenciaHasta: string;
  urlDetalle?: string;
  error?: string;
  estimado: boolean;
}

// Todo lo que puede pasar al consultar el hub. `ok` puede traer planes con `error`: es una
// respuesta parcial y no una falla. Las otras variantes son fallas de la consulta entera.
export type ResultadoHub =
  | { tipo: "ok"; planes: PlanCotizado[] }
  | { tipo: "timeout" }
  | { tipo: "sin_conexion" }
  // El hub respondió con un status de error, o con un cuerpo que no es una lista de planes.
  | { tipo: "error_hub"; status: number };

export interface OpcionesHub {
  // Access token del PAS. El hub lo valida cuando exista ERP-300.
  token?: string;
}

export interface HubCotizaciones {
  // No lanza: cualquier falla vuelve como una variante de `ResultadoHub`.
  cotizar(solicitud: SolicitudHub, opciones?: OpcionesHub): Promise<ResultadoHub>;
}
