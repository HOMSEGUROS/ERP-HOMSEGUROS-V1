// Cliente compartido de la API de Mercantil Andina — ERP-333 (T-2)
// Config por env, token en memoria con su vencimiento y cabeceras de autenticación.
// Lo usan el ACL de cotización y la función de vehículos. Sin cambios de comportamiento
// respecto de lo que estaba dentro de prov_mercantil_andina.ts.

import { AppError } from "./types.ts";
import type { HttpClient } from "./httpClient.ts";

const MARGEN_RENOVACION_MS = 60_000;

export interface ConfigMercantil {
  subscriptionKey: string;
  clientId: string;
  username: string;
  password: string;
  grantType: string;
  productorId: number;
  comision: number;
  bonificacion: number;
}

interface TokenCache {
  access_token: string;
  expiraEn: number;
}

let tokenCache: TokenCache | null = null;
let renovacionEnVuelo: Promise<string> | null = null;
let nowMs = () => Date.now();

export function resetMercantilTokenCacheForTests(): void {
  tokenCache = null;
  renovacionEnVuelo = null;
}

export function setMercantilNowForTests(fn: () => number): void {
  nowMs = fn;
}

function leerEnv(nombre: string): string | undefined {
  const valor = Deno.env.get(nombre);
  if (valor === undefined || valor === "") return undefined;
  return valor;
}

function leerNumero(nombre: string, defecto?: number): number | undefined {
  const crudo = leerEnv(nombre);
  if (crudo === undefined) return defecto;
  const n = Number(crudo);
  if (!Number.isFinite(n)) return undefined;
  return n;
}

export function leerConfig(productorAsignado?: number): ConfigMercantil | "invalida" {
  const subscriptionKey = leerEnv("MERCANTIL_SUBSCRIPTION_KEY");
  const clientId = leerEnv("MERCANTIL_CLIENT_ID");
  const username = leerEnv("MERCANTIL_USERNAME");
  const password = leerEnv("MERCANTIL_PASSWORD");
  const apiBase = leerEnv("MERCANTIL_API_BASE");
  const productorId = productorAsignado ?? leerNumero("MERCANTIL_PRODUCTOR_ID");
  const comision = leerNumero("MERCANTIL_COMISION", 10);
  const bonificacion = leerNumero("MERCANTIL_BONIFICACION", 10);
  const grantType = leerEnv("MERCANTIL_GRANT_TYPE") ?? "password";
  if (
    !subscriptionKey ||
    !clientId ||
    !username ||
    !password ||
    !apiBase ||
    productorId === undefined ||
    comision === undefined ||
    bonificacion === undefined
  ) {
    return "invalida";
  }
  return {
    subscriptionKey,
    clientId,
    username,
    password,
    grantType,
    productorId,
    comision,
    bonificacion,
  };
}

export function cabecerasAuth(config: ConfigMercantil, token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Ocp-Apim-Subscription-Key": config.subscriptionKey,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function es401(err: unknown): boolean {
  return err instanceof AppError && err.httpStatus === 401;
}

// Descarta el token en memoria. Devuelve si había uno: el reintento ante 401 solo vale si lo había.
export function invalidarToken(): boolean {
  const habia = tokenCache !== null;
  tokenCache = null;
  return habia;
}

export function obtenerJWT(
  httpClient: HttpClient,
  config: ConfigMercantil,
  signal: AbortSignal,
): Promise<string> {
  const ahora = nowMs();
  if (tokenCache && ahora < tokenCache.expiraEn - MARGEN_RENOVACION_MS) {
    return Promise.resolve(tokenCache.access_token);
  }
  if (renovacionEnVuelo) return renovacionEnVuelo;

  renovacionEnVuelo = pedirToken(httpClient, config, signal).finally(() => {
    renovacionEnVuelo = null;
  });
  return renovacionEnVuelo;
}

async function pedirToken(
  httpClient: HttpClient,
  config: ConfigMercantil,
  signal: AbortSignal,
): Promise<string> {
  const body = new URLSearchParams({
    client_id: config.clientId,
    username: config.username,
    password: config.password,
    grant_type: config.grantType,
  }).toString();

  const response = await httpClient.post<{ access_token?: string; expires_in?: number }>(
    "/credenciales/v2/",
    body,
    signal,
    {
      ...cabecerasAuth(config),
      "content-type": "application/x-www-form-urlencoded",
    },
  );

  if (!response.access_token) {
    throw new AppError("token ausente", "TOKEN_PROVEEDOR");
  }

  const expiresInS = response.expires_in ?? 3600;
  tokenCache = {
    access_token: response.access_token,
    expiraEn: nowMs() + expiresInS * 1000,
  };
  return response.access_token;
}
