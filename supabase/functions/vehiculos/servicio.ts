// Servicio de catálogo de vehículos sobre la API de Mercantil — ERP-333 (T-4).
// Usa el cliente compartido (_shared/mercantil.ts): un token por proceso, sin login propio.

import { AppError } from "../_shared/types.ts";
import type { HttpClient } from "../_shared/httpClient.ts";
import {
  cabecerasAuth,
  es401,
  invalidarToken,
  leerConfig,
  obtenerJWT,
} from "../_shared/mercantil.ts";

export const TIEMPO_ESPERA_BUSQUEDA_MS = 5_000;
const LIMITE_RESULTADOS = 20;

export interface VersionVehiculo {
  infoauto: number;
  nombre: string;
}

export interface ResultadoBusqueda {
  resultados: VersionVehiculo[];
  total: number;
}

export interface CatalogoPuerto {
  buscar(q: string, anio: number, signal: AbortSignal): Promise<ResultadoBusqueda>;
}

// Forma real de GET /vehiculos/v1/?q=&anio=&limit=20&tipo=AUTO (apidev, ERP-330).
interface RespuestaBusquedaWire {
  datos?: Array<{ codigo?: unknown; nombre?: unknown; infoauto?: unknown }>;
  cantidad?: number;
  total?: number;
}

export class ServicioVehiculos implements CatalogoPuerto {
  constructor(private readonly http: HttpClient) {}

  async buscar(q: string, anio: number, signal: AbortSignal): Promise<ResultadoBusqueda> {
    const path = `/vehiculos/v1/?q=${encodeURIComponent(q)}&anio=${anio}` +
      `&limit=${LIMITE_RESULTADOS}&tipo=AUTO`;
    const wire = await this.get<RespuestaBusquedaWire>(path, signal);
    const lista = Array.isArray(wire?.datos) ? wire.datos : [];
    const resultados: VersionVehiculo[] = [];
    for (const v of lista) {
      if (Number.isInteger(v.infoauto) && typeof v.nombre === "string" && v.nombre !== "") {
        resultados.push({ infoauto: v.infoauto as number, nombre: v.nombre });
      }
    }
    const total = typeof wire?.total === "number" ? wire.total : resultados.length;
    return { resultados, total };
  }

  // GET autenticado con un reintento ante 401 (token vencido o revocado), como el ACL de cotizar.
  private async get<T>(path: string, signal: AbortSignal): Promise<T> {
    const config = leerConfig();
    if (config === "invalida") throw new AppError("config de Mercantil incompleta", "CONFIG_PROVEEDOR");
    const token = await obtenerJWT(this.http, config, signal);
    try {
      return await this.http.get<T>(path, signal, cabecerasAuth(config, token));
    } catch (err) {
      if (!es401(err) || !invalidarToken()) throw err;
      const nuevo = await obtenerJWT(this.http, config, signal);
      return await this.http.get<T>(path, signal, cabecerasAuth(config, nuevo));
    }
  }
}
