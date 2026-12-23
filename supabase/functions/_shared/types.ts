// Tipos canónicos y contratos entre capas — HOM SEGUROS
// Paso 02 de la cadena PLAN_ESTILO_ARQUITECTONICO
// Este archivo es la fuente de verdad de contratos entre capas.

// Vehículo en la solicitud: con código InfoAuto marca y modelo son opcionales; sin él son obligatorios (ERP-333).
export type VehiculoSolicitud =
  | {
      infoauto: number;
      anio: number;
      patente: string;
      marca?: string;
      modelo?: string;
    }
  | {
      infoauto?: undefined;
      marca: string;
      modelo: string;
      anio: number;
      patente: string;
    };

// Entrada canónica (ramo: automotor | hogar)
export interface SolicitudCotizacion {
  ramo: "automotor" | "hogar";
  // Obligatorios en hogar; opcionales en automotor (ERP-330): el ACL de Mercantil no los envía y
  // el front no los tiene (ERP-241 SUP-8, PA-5).
  conductor?: {
    dni: string;
    fechaNacimiento?: string; // ISO 8601. Obligatoria en Hogar.
  };
  coberturaDeseada?: "terceros" | "terceros_completo" | "todo_riesgo";
  vehiculo?: VehiculoSolicitud;
  inmueble?: {
    direccion: string;
    tipoPropiedad: "casa" | "departamento" | "consorcio" | "comercio";
    anioConstruccion?: number;
  };
  codigoPostal?: string;
  localidad?: string; // nombre de la localidad: Mercantil la busca por nombre, no por CP (ERP-327)
  uso?: "particular" | "comercial";
  gnc?: boolean;
  ceroKm?: boolean;
  sumaAsegurada?: number;
}

// Salida canónica (uno o más planes por proveedor)
export interface CotizacionCanonica {
  proveedorId: string;
  prima: number;          // en ARS; 0 si "No disponible" (mockeado)
  moneda: "ARS" | "USD";
  cobertura: string;      // descripción normalizada del plan
  vigenciaDesde: string;  // ISO 8601
  vigenciaHasta: string;
  urlDetalle?: string;
  error?: string;         // presente si el proveedor falló o es "No disponible"
  estimado: boolean;      // true si es stub/mock/esqueleto; false si es aseguradora real
}

// Interfaz de ACL por proveedor (proveedorId: SUP-9, no constructor.name)
export interface IProveedorACL {
  readonly proveedorId: string;
  cotizar(solicitud: SolicitudCotizacion, signal: AbortSignal): Promise<CotizacionCanonica[]>;
}

// Interfaz de Circuit Breaker
export interface ICircuitBreaker {
  isOpen(): boolean;
  recordSuccess(): void;
  recordFailure(): void;
}

// Opciones de Circuit Breaker
export interface CircuitBreakerOpciones {
  umbralFallas: number;
  ventanaMs: number;
  tiempoRecuperacionMs: number;
}

// Error tipado de la aplicación
export class AppError extends Error {
  readonly code: string;
  readonly httpStatus?: number;
  constructor(message: string, code: string, httpStatus?: number) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}