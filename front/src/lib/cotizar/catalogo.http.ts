import type {
  CatalogoVehiculos,
  MarcaVehiculo,
  OpcionesCatalogo,
  ResultadoBusquedaVehiculos,
  ResultadoCatalogo,
  VersionVehiculo,
} from "./catalogo";
import { prepararBusqueda } from "./normalizar";

// Más que los 5 s (catálogo) y 15 s (valor) de la Edge Function `vehiculos`: así su 504 llega antes.
export const TIEMPO_ESPERA_CATALOGO_MS = 8_000;
export const TIEMPO_ESPERA_VALOR_MS = 18_000;

export interface OpcionesCatalogoHttp {
  url: string;
  tiempoEsperaCatalogoMs?: number;
  tiempoEsperaValorMs?: number;
  fetchImpl?: typeof fetch;
}

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esVersion(valor: unknown): valor is VersionVehiculo {
  return (
    esRegistro(valor) &&
    typeof valor.infoauto === "number" &&
    Number.isInteger(valor.infoauto) &&
    valor.infoauto > 0 &&
    typeof valor.nombre === "string" &&
    valor.nombre !== ""
  );
}

function esMarca(valor: unknown): valor is MarcaVehiculo {
  return (
    esRegistro(valor) &&
    typeof valor.codigo === "number" &&
    Number.isInteger(valor.codigo) &&
    typeof valor.nombre === "string" &&
    valor.nombre !== ""
  );
}

function extraerBusqueda(cuerpo: unknown): ResultadoBusquedaVehiculos | undefined {
  if (!esRegistro(cuerpo) || !Array.isArray(cuerpo.resultados) || !cuerpo.resultados.every(esVersion)) {
    return undefined;
  }
  if (typeof cuerpo.total !== "number" || !Number.isInteger(cuerpo.total) || cuerpo.total < 0) {
    return undefined;
  }
  return {
    resultados: cuerpo.resultados.map(({ infoauto, nombre }) => ({ infoauto, nombre })),
    total: cuerpo.total,
  };
}

function extraerMarcas(cuerpo: unknown): MarcaVehiculo[] | undefined {
  if (!esRegistro(cuerpo) || !Array.isArray(cuerpo.marcas) || !cuerpo.marcas.every(esMarca)) {
    return undefined;
  }
  return cuerpo.marcas.map(({ codigo, nombre }) => ({ codigo, nombre }));
}

function extraerModelos(cuerpo: unknown): string[] | undefined {
  if (
    !esRegistro(cuerpo) ||
    !Array.isArray(cuerpo.modelos) ||
    !cuerpo.modelos.every((m): m is string => typeof m === "string" && m !== "")
  ) {
    return undefined;
  }
  return [...cuerpo.modelos];
}

function extraerVersiones(cuerpo: unknown): VersionVehiculo[] | undefined {
  if (!esRegistro(cuerpo) || !Array.isArray(cuerpo.versiones) || !cuerpo.versiones.every(esVersion)) {
    return undefined;
  }
  return cuerpo.versiones.map(({ infoauto, nombre }) => ({ infoauto, nombre }));
}

function extraerValor(cuerpo: unknown): number | null | undefined {
  if (!esRegistro(cuerpo)) return undefined;
  if (cuerpo.valor === null) return null;
  if (typeof cuerpo.valor === "number" && Number.isFinite(cuerpo.valor)) return cuerpo.valor;
  return undefined;
}

function fueTimeout(error: unknown): boolean {
  return error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
}

export class CatalogoVehiculosHttp implements CatalogoVehiculos {
  private readonly url: string;
  private readonly tiempoEsperaCatalogoMs: number;
  private readonly tiempoEsperaValorMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor({
    url,
    tiempoEsperaCatalogoMs = TIEMPO_ESPERA_CATALOGO_MS,
    tiempoEsperaValorMs = TIEMPO_ESPERA_VALOR_MS,
    fetchImpl = fetch,
  }: OpcionesCatalogoHttp) {
    this.url = url.replace(/\/+$/, "");
    this.tiempoEsperaCatalogoMs = tiempoEsperaCatalogoMs;
    this.tiempoEsperaValorMs = tiempoEsperaValorMs;
    this.fetchImpl = fetchImpl;
  }

  buscar(
    texto: string,
    anio: number,
    { token }: OpcionesCatalogo = {},
  ): Promise<ResultadoCatalogo<ResultadoBusquedaVehiculos>> {
    const q = encodeURIComponent(prepararBusqueda(texto));
    return this.consultar(`/buscar?q=${q}&anio=${anio}`, this.tiempoEsperaCatalogoMs, extraerBusqueda, token);
  }

  marcas({ token }: OpcionesCatalogo = {}): Promise<ResultadoCatalogo<MarcaVehiculo[]>> {
    return this.consultar("/marcas", this.tiempoEsperaCatalogoMs, extraerMarcas, token);
  }

  modelos(marca: number, anio: number, { token }: OpcionesCatalogo = {}): Promise<ResultadoCatalogo<string[]>> {
    return this.consultar(
      `/modelos?marca=${marca}&anio=${anio}`,
      this.tiempoEsperaCatalogoMs,
      extraerModelos,
      token,
    );
  }

  versiones(
    marca: number,
    anio: number,
    modelo: string,
    { token }: OpcionesCatalogo = {},
  ): Promise<ResultadoCatalogo<VersionVehiculo[]>> {
    const ruta = `/versiones?marca=${marca}&anio=${anio}&modelo=${encodeURIComponent(modelo)}`;
    return this.consultar(ruta, this.tiempoEsperaCatalogoMs, extraerVersiones, token);
  }

  valor(
    infoauto: number,
    anio: number,
    { token }: OpcionesCatalogo = {},
  ): Promise<ResultadoCatalogo<number | null>> {
    return this.consultar(
      `/valor?infoauto=${infoauto}&anio=${anio}`,
      this.tiempoEsperaValorMs,
      extraerValor,
      token,
    );
  }

  private async consultar<T>(
    ruta: string,
    tiempoEsperaMs: number,
    extraer: (cuerpo: unknown) => T | undefined,
    token?: string,
  ): Promise<ResultadoCatalogo<T>> {
    const headers: Record<string, string> = {};
    if (token) headers.authorization = `Bearer ${token}`;

    try {
      const res = await this.fetchImpl(`${this.url}${ruta}`, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(tiempoEsperaMs),
      });
      if (!res.ok) return { tipo: "error", status: res.status };

      const cuerpo: unknown = await res.json().catch((error: unknown) => {
        if (fueTimeout(error)) throw error;
        return undefined;
      });
      const datos = extraer(cuerpo);
      return datos === undefined ? { tipo: "error", status: res.status } : { tipo: "ok", datos };
    } catch (error) {
      return fueTimeout(error) ? { tipo: "timeout" } : { tipo: "sin_conexion" };
    }
  }
}
