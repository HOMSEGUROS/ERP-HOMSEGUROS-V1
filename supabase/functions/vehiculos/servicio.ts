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
// El valor encadena dos llamadas y /infoauto/{x} tardó 7,6 y 13 s (SUP-2).
export const TIEMPO_ESPERA_VALOR_MS = 15_000;
const LIMITE_RESULTADOS = 20;
const TTL_MARCAS_MS = 60 * 60 * 1000; // SUP-5: las marcas casi no cambian

export interface VersionVehiculo {
  infoauto: number;
  nombre: string;
}

export interface ResultadoBusqueda {
  resultados: VersionVehiculo[];
  total: number;
}

export interface Marca {
  codigo: number;
  nombre: string;
}

export interface CatalogoPuerto {
  buscar(q: string, anio: number, signal: AbortSignal): Promise<ResultadoBusqueda>;
  marcas(signal: AbortSignal): Promise<Marca[]>;
  modelos(marca: number, anio: number, signal: AbortSignal): Promise<string[]>;
  versiones(marca: number, anio: number, modelo: string, signal: AbortSignal): Promise<VersionVehiculo[]>;
  valor(infoauto: number, anio: number, signal: AbortSignal): Promise<number | null>;
}

// Forma real de GET /vehiculos/v1/?q=&anio=&limit=20&tipo=AUTO (apidev, ERP-330).
interface RespuestaBusquedaWire {
  datos?: Array<{ codigo?: unknown; nombre?: unknown; infoauto?: unknown }>;
  cantidad?: number;
  total?: number;
}

// Formas de la colección de Postman de Mercantil (APIS/MercantilAndina): listas sueltas, sin {datos}.
interface MarcaWire {
  desc?: unknown;
  codigo?: unknown;
}
interface VersionWire {
  codigo?: unknown;
  desc?: unknown;
}
interface RegistroInfoautoWire {
  id?: unknown;
}
interface ValoresWire {
  datos?: Array<{ anio?: unknown; valor?: unknown }>;
}

function quitarEspacios(texto: string): string {
  return texto.replace(/\s+/g, " ").trim();
}

function es400(err: unknown): boolean {
  return err instanceof AppError && err.httpStatus === 400;
}

function esInfoautoPositivo(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isInteger(valor) && valor > 0;
}

export class ServicioVehiculos implements CatalogoPuerto {
  private marcasEnMemoria: { marcas: Marca[]; venceEn: number } | null = null;

  constructor(private readonly http: HttpClient, private readonly ahoraMs: () => number = Date.now) {}

  async buscar(q: string, anio: number, signal: AbortSignal): Promise<ResultadoBusqueda> {
    const path = `/vehiculos/v1/?q=${encodeURIComponent(q)}&anio=${anio}` +
      `&limit=${LIMITE_RESULTADOS}&tipo=AUTO`;
    const wire = await this.get<RespuestaBusquedaWire>(path, signal);
    const lista = Array.isArray(wire?.datos) ? wire.datos : [];
    const resultados: VersionVehiculo[] = [];
    for (const v of lista) {
      if (esInfoautoPositivo(v.infoauto) && typeof v.nombre === "string" && v.nombre !== "") {
        resultados.push({ infoauto: v.infoauto, nombre: v.nombre });
      }
    }
    const total = typeof wire?.total === "number" ? wire.total : resultados.length;
    return { resultados, total };
  }

  // Las marcas se guardan 1 hora en memoria de la instancia (SUP-5). Se filtra el separador
  // «---------------» y se conserva el orden de Mercantil: primero las más usadas, luego A a Z.
  async marcas(signal: AbortSignal): Promise<Marca[]> {
    const ahora = this.ahoraMs();
    if (this.marcasEnMemoria && ahora < this.marcasEnMemoria.venceEn) return this.marcasEnMemoria.marcas;
    const wire = await this.get<MarcaWire[]>("/vehiculos/v1/marcas", signal);
    const marcas: Marca[] = [];
    for (const m of Array.isArray(wire) ? wire : []) {
      if (!Number.isInteger(m?.codigo) || typeof m.desc !== "string") continue;
      const nombre = quitarEspacios(m.desc);
      if (nombre === "" || /^-+$/.test(nombre)) continue;
      marcas.push({ codigo: m.codigo as number, nombre });
    }
    this.marcasEnMemoria = { marcas, venceEn: ahora + TTL_MARCAS_MS };
    return marcas;
  }

  // Los modelos se devuelven tal cual vienen («CAMARO SS      L|17»): el texto exacto es lo que
  // Mercantil espera después en /versiones, así que no se limpia.
  async modelos(marca: number, anio: number, signal: AbortSignal): Promise<string[]> {
    const wire = await this.getDeEntrada<unknown[]>(`/vehiculos/v1/marcas/${marca}/${anio}`, signal);
    return (Array.isArray(wire) ? wire : []).filter((m): m is string => typeof m === "string" && m !== "");
  }

  async versiones(
    marca: number,
    anio: number,
    modelo: string,
    signal: AbortSignal,
  ): Promise<VersionVehiculo[]> {
    const path = `/vehiculos/v1/marcas/${marca}/${anio}/${encodeURIComponent(modelo)}`;
    const wire = await this.getDeEntrada<VersionWire[]>(path, signal);
    const versiones: VersionVehiculo[] = [];
    for (const v of Array.isArray(wire) ? wire : []) {
      if (!esInfoautoPositivo(v?.codigo) || typeof v.desc !== "string") continue;
      const nombre = quitarEspacios(v.desc);
      if (nombre !== "") versiones.push({ infoauto: v.codigo, nombre });
    }
    return versiones;
  }

  // Valor de referencia del año. infoauto -> id (varios registros posibles: se toma el primero con id)
  // y luego /valores. Un vehículo o un valor que Mercantil no tiene da null, no un error.
  async valor(infoauto: number, anio: number, signal: AbortSignal): Promise<number | null> {
    try {
      const registros = await this.get<RegistroInfoautoWire[]>(`/vehiculos/v1/infoauto/${infoauto}`, signal);
      const id = (Array.isArray(registros) ? registros : []).find((r) => Number.isInteger(r?.id))?.id;
      if (id === undefined) return null;
      const wire = await this.get<ValoresWire>(`/vehiculos/v1/${id}/valores`, signal);
      const dato = (Array.isArray(wire?.datos) ? wire.datos : []).find(
        (d) => d?.anio === anio && typeof d.valor === "number",
      );
      return dato ? (dato.valor as number) : null;
    } catch (err) {
      if (es400(err)) return null; // EMI2923 «El vehículo no existe»
      throw err;
    }
  }

  // Un 400 de Mercantil en el catálogo es una marca o un modelo que no existe (ERR0066): es
  // entrada inválida del PAS, no una caída del proveedor.
  private async getDeEntrada<T>(path: string, signal: AbortSignal): Promise<T> {
    try {
      return await this.get<T>(path, signal);
    } catch (err) {
      if (es400(err)) throw new AppError("entrada rechazada por Mercantil", "SOLICITUD_INVALIDA", 400);
      throw err;
    }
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
