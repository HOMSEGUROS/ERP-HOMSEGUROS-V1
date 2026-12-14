"use server";

import { verifySession } from "../auth/dal";
import { getAccessToken } from "../auth/session";
import type {
  MarcaVehiculo,
  ResultadoBusquedaVehiculos,
  ResultadoCatalogo,
  VersionVehiculo,
} from "./catalogo";
import { CatalogoVehiculosHttp } from "./catalogo.http";
import { anioValido, prepararBusqueda, textoConsultable } from "./normalizar";

const RUTA_VEHICULOS = "/functions/v1/vehiculos";
const MAX_ENTERO = 999_999_999;
const MAX_MODELO = 100;

function urlDelCatalogo(): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base.replace(/\/+$/, "")}${RUTA_VEHICULOS}`;
}

function esEnteroPositivo(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isInteger(valor) && valor > 0 && valor <= MAX_ENTERO;
}

function esAnioValido(valor: unknown): valor is number {
  return typeof valor === "number" && anioValido(valor, new Date());
}

function esModeloValido(valor: unknown): valor is string {
  if (typeof valor !== "string" || valor.length > MAX_MODELO) return false;
  const recortado = valor.trim();
  return recortado !== "" && !/^\.+$/.test(recortado);
}

// Sesión y rol primero (mismo límite de seguridad que `cotizador.acciones.ts`), luego entradas,
// luego configuración y token. El token del PAS nunca sale del servidor.
async function conAccesoPas<T>(
  preparar: () => ((http: CatalogoVehiculosHttp, token: string) => Promise<ResultadoCatalogo<T>>) | null,
): Promise<ResultadoCatalogo<T>> {
  const sesion = await verifySession();
  if (sesion.rol !== "pas") throw new Error("Sin permiso");

  const ejecutar = preparar();
  if (!ejecutar) return { tipo: "error", status: 400 };

  const url = urlDelCatalogo();
  if (!url) return { tipo: "error", status: 500 };

  const token = await getAccessToken();
  if (!token) return { tipo: "error", status: 401 };

  return ejecutar(new CatalogoVehiculosHttp({ url }), token);
}

export async function buscarVehiculosAccion(
  texto: unknown,
  anio: unknown,
): Promise<ResultadoCatalogo<ResultadoBusquedaVehiculos>> {
  return conAccesoPas(() => {
    if (typeof texto !== "string" || !esAnioValido(anio)) return null;
    const q = prepararBusqueda(texto);
    if (!textoConsultable(q)) return null;
    return (http, token) => http.buscar(q, anio, { token });
  });
}

export async function listarMarcasAccion(): Promise<ResultadoCatalogo<MarcaVehiculo[]>> {
  return conAccesoPas(() => (http, token) => http.marcas({ token }));
}

export async function listarModelosAccion(
  marca: unknown,
  anio: unknown,
): Promise<ResultadoCatalogo<string[]>> {
  return conAccesoPas(() => {
    if (!esEnteroPositivo(marca) || !esAnioValido(anio)) return null;
    return (http, token) => http.modelos(marca, anio, { token });
  });
}

export async function listarVersionesAccion(
  marca: unknown,
  anio: unknown,
  modelo: unknown,
): Promise<ResultadoCatalogo<VersionVehiculo[]>> {
  return conAccesoPas(() => {
    if (!esEnteroPositivo(marca) || !esAnioValido(anio) || !esModeloValido(modelo)) return null;
    return (http, token) => http.versiones(marca, anio, modelo, { token });
  });
}

export async function obtenerValorVehiculoAccion(
  infoauto: unknown,
  anio: unknown,
): Promise<ResultadoCatalogo<number | null>> {
  return conAccesoPas(() => {
    if (!esEnteroPositivo(infoauto) || !esAnioValido(anio)) return null;
    return (http, token) => http.valor(infoauto, anio, { token });
  });
}
