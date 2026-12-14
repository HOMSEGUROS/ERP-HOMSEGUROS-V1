// Contrato neutro del front con el catálogo de vehículos (ERP-333, ADR-005).
// No expone tipos de Mercantil ni detalles de transporte.

export interface VersionVehiculo {
  infoauto: number;
  nombre: string;
}

export interface MarcaVehiculo {
  codigo: number;
  nombre: string;
}

export interface ResultadoBusquedaVehiculos {
  resultados: VersionVehiculo[];
  total: number;
}

export type ResultadoCatalogo<T> =
  | { tipo: "ok"; datos: T }
  | { tipo: "timeout" }
  | { tipo: "sin_conexion" }
  | { tipo: "error"; status: number };

export interface OpcionesCatalogo {
  token?: string;
}

export interface CatalogoVehiculos {
  // Ningún método lanza: cualquier falla vuelve como una variante de `ResultadoCatalogo`.
  buscar(
    texto: string,
    anio: number,
    opciones?: OpcionesCatalogo,
  ): Promise<ResultadoCatalogo<ResultadoBusquedaVehiculos>>;
  marcas(opciones?: OpcionesCatalogo): Promise<ResultadoCatalogo<MarcaVehiculo[]>>;
  modelos(marca: number, anio: number, opciones?: OpcionesCatalogo): Promise<ResultadoCatalogo<string[]>>;
  versiones(
    marca: number,
    anio: number,
    modelo: string,
    opciones?: OpcionesCatalogo,
  ): Promise<ResultadoCatalogo<VersionVehiculo[]>>;
  valor(infoauto: number, anio: number, opciones?: OpcionesCatalogo): Promise<ResultadoCatalogo<number | null>>;
}
