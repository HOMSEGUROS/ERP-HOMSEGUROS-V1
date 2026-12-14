import type {
  CatalogoVehiculos,
  MarcaVehiculo,
  ResultadoBusquedaVehiculos,
  ResultadoCatalogo,
  VersionVehiculo,
} from "./catalogo";
import {
  buscarVehiculosAccion,
  listarMarcasAccion,
  listarModelosAccion,
  listarVersionesAccion,
  obtenerValorVehiculoAccion,
} from "./catalogo.acciones";

async function invocar<T>(accion: () => Promise<ResultadoCatalogo<T>>): Promise<ResultadoCatalogo<T>> {
  try {
    return await accion();
  } catch {
    return { tipo: "sin_conexion" };
  }
}

export class CatalogoVehiculosRemoto implements CatalogoVehiculos {
  buscar(texto: string, anio: number): Promise<ResultadoCatalogo<ResultadoBusquedaVehiculos>> {
    return invocar(() => buscarVehiculosAccion(texto, anio));
  }

  marcas(): Promise<ResultadoCatalogo<MarcaVehiculo[]>> {
    return invocar(() => listarMarcasAccion());
  }

  modelos(marca: number, anio: number): Promise<ResultadoCatalogo<string[]>> {
    return invocar(() => listarModelosAccion(marca, anio));
  }

  versiones(marca: number, anio: number, modelo: string): Promise<ResultadoCatalogo<VersionVehiculo[]>> {
    return invocar(() => listarVersionesAccion(marca, anio, modelo));
  }

  valor(infoauto: number, anio: number): Promise<ResultadoCatalogo<number | null>> {
    return invocar(() => obtenerValorVehiculoAccion(infoauto, anio));
  }
}
