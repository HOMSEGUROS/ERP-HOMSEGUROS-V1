"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { catalogoVehiculos } from "../../lib/cotizar";
import type { CatalogoVehiculos, MarcaVehiculo, VersionVehiculo } from "../../lib/cotizar/catalogo";
import { BrandButton } from "../ui/brand-button";
import { claseCampo } from "../ui/field-style";

export type EstadoPaso<T> =
  | { tipo: "inactivo" }
  | { tipo: "cargando" }
  | { tipo: "listo"; items: T[] }
  | { tipo: "error" };

export interface EstadoCascada {
  marcas: EstadoPaso<MarcaVehiculo>;
  marcaElegida: number | null;
  modelos: EstadoPaso<string>;
  modeloElegido: string | null;
  versiones: EstadoPaso<VersionVehiculo>;
}

export const ESTADO_CASCADA_INICIAL: EstadoCascada = {
  marcas: { tipo: "inactivo" },
  marcaElegida: null,
  modelos: { tipo: "inactivo" },
  modeloElegido: null,
  versiones: { tipo: "inactivo" },
};

interface OpcionesControladorCascada {
  catalogo: Pick<CatalogoVehiculos, "marcas" | "modelos" | "versiones">;
  onEstado: (estado: EstadoCascada) => void;
}

export function crearControladorCascada({ catalogo, onEstado }: OpcionesControladorCascada) {
  let estado: EstadoCascada = { ...ESTADO_CASCADA_INICIAL };
  let seqMarcas = 0;
  let seqModelos = 0;
  let seqVersiones = 0;

  const emitir = (parcial: Partial<EstadoCascada>) => {
    estado = { ...estado, ...parcial };
    onEstado(estado);
  };

  const cargarMarcas = async () => {
    const id = ++seqMarcas;
    emitir({ marcas: { tipo: "cargando" } });
    const respuesta = await catalogo.marcas();
    if (id !== seqMarcas) return;
    if (respuesta.tipo === "ok") {
      emitir({ marcas: { tipo: "listo", items: respuesta.datos } });
      return;
    }
    emitir({ marcas: { tipo: "error" } });
  };

  const elegirMarca = async (marca: number, anio: number) => {
    const id = ++seqModelos;
    seqVersiones += 1;
    emitir({
      marcaElegida: marca,
      modeloElegido: null,
      modelos: { tipo: "cargando" },
      versiones: { tipo: "inactivo" },
    });
    const respuesta = await catalogo.modelos(marca, anio);
    if (id !== seqModelos) return;
    if (respuesta.tipo === "ok") {
      emitir({ modelos: { tipo: "listo", items: respuesta.datos } });
      return;
    }
    emitir({ modelos: { tipo: "error" } });
  };

  const elegirModelo = async (modelo: string, anio: number) => {
    if (estado.marcaElegida === null) return;
    const marca = estado.marcaElegida;
    const id = ++seqVersiones;
    emitir({ modeloElegido: modelo, versiones: { tipo: "cargando" } });
    const respuesta = await catalogo.versiones(marca, anio, modelo);
    if (id !== seqVersiones) return;
    if (respuesta.tipo === "ok") {
      emitir({ versiones: { tipo: "listo", items: respuesta.datos } });
      return;
    }
    emitir({ versiones: { tipo: "error" } });
  };

  const cambiarAnio = (anio: number | null) => {
    seqModelos += 1;
    seqVersiones += 1;
    if (anio !== null && estado.marcaElegida !== null) {
      void elegirMarca(estado.marcaElegida, anio);
      return;
    }
    emitir({
      modeloElegido: null,
      modelos: { tipo: "inactivo" },
      versiones: { tipo: "inactivo" },
    });
  };

  const reintentar = (anio: number | null) => {
    if (estado.marcas.tipo === "error") {
      void cargarMarcas();
      return;
    }
    if (estado.modelos.tipo === "error" && estado.marcaElegida !== null && anio !== null) {
      void elegirMarca(estado.marcaElegida, anio);
      return;
    }
    if (
      estado.versiones.tipo === "error" &&
      estado.marcaElegida !== null &&
      estado.modeloElegido !== null &&
      anio !== null
    ) {
      void elegirModelo(estado.modeloElegido, anio);
    }
  };

  const cancelar = () => {
    seqMarcas += 1;
    seqModelos += 1;
    seqVersiones += 1;
  };

  return { cargarMarcas, elegirMarca, elegirModelo, cambiarAnio, reintentar, cancelar };
}

export interface VistaCascadaVehiculoProps {
  anio: number | null;
  estado: EstadoCascada;
  error?: string;
  deshabilitado?: boolean;
  onElegirMarca: (marca: number) => void;
  onElegirModelo: (modelo: string) => void;
  onElegirVersion: (version: VersionVehiculo) => void;
  onReintentar: () => void;
  onVolverABuscar: () => void;
}

export function VistaCascadaVehiculo({
  anio,
  estado,
  error,
  deshabilitado = false,
  onElegirMarca,
  onElegirModelo,
  onElegirVersion,
  onReintentar,
  onVolverABuscar,
}: VistaCascadaVehiculoProps) {
  const hayErrorCatalogo =
    estado.marcas.tipo === "error" || estado.modelos.tipo === "error" || estado.versiones.tipo === "error";
  const sinModelos = estado.modelos.tipo === "listo" && estado.modelos.items.length === 0;

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <label className="flex w-full min-w-0 flex-col gap-1.5">
        <span className="text-sm font-medium text-title">Marca</span>
        <select
          name="marca"
          value={estado.marcaElegida !== null ? String(estado.marcaElegida) : ""}
          disabled={deshabilitado || estado.marcas.tipo !== "listo"}
          onChange={(e) => {
            if (e.target.value !== "") onElegirMarca(Number(e.target.value));
          }}
          className={claseCampo(false, "w-full")}
        >
          <option value="">{estado.marcas.tipo === "cargando" ? "Cargando marcas…" : "Elegí la marca"}</option>
          {estado.marcas.tipo === "listo"
            ? estado.marcas.items.map((m) => (
                <option key={m.codigo} value={String(m.codigo)}>
                  {m.nombre}
                </option>
              ))
            : null}
        </select>
      </label>

      <label className="flex w-full min-w-0 flex-col gap-1.5">
        <span className="text-sm font-medium text-title">Modelo</span>
        <select
          name="modelo"
          value={estado.modeloElegido ?? ""}
          disabled={deshabilitado || estado.marcaElegida === null || estado.modelos.tipo !== "listo" || sinModelos}
          onChange={(e) => {
            if (e.target.value !== "") onElegirModelo(e.target.value);
          }}
          className={claseCampo(false, "w-full")}
        >
          <option value="">{estado.modelos.tipo === "cargando" ? "Cargando modelos…" : "Elegí el modelo"}</option>
          {estado.modelos.tipo === "listo"
            ? estado.modelos.items.map((modelo) => (
                <option key={modelo} value={modelo}>
                  {modelo}
                </option>
              ))
            : null}
        </select>
        {sinModelos && anio !== null ? (
          <span className="text-xs text-hint">No hay modelos de esa marca para el año {anio}</span>
        ) : null}
      </label>

      <label className="flex w-full min-w-0 flex-col gap-1.5">
        <span className="text-sm font-medium text-title">Versión</span>
        <select
          name="version"
          value=""
          aria-invalid={error ? true : undefined}
          disabled={
            deshabilitado ||
            estado.modeloElegido === null ||
            estado.versiones.tipo !== "listo" ||
            estado.versiones.items.length === 0
          }
          onChange={(e) => {
            if (estado.versiones.tipo !== "listo") return;
            const encontrada = estado.versiones.items.find((v) => String(v.infoauto) === e.target.value);
            if (encontrada) onElegirVersion(encontrada);
          }}
          className={claseCampo(Boolean(error), "w-full")}
        >
          <option value="">
            {estado.versiones.tipo === "cargando" ? "Cargando versiones…" : "Elegí la versión"}
          </option>
          {estado.versiones.tipo === "listo"
            ? estado.versiones.items.map((v) => (
                <option key={v.infoauto} value={String(v.infoauto)}>
                  {v.nombre}
                </option>
              ))
            : null}
        </select>
        {error ? <span className="text-xs text-danger">{error}</span> : null}
      </label>

      {hayErrorCatalogo ? (
        <div role="status" className="flex flex-col items-start gap-2 rounded-lg border border-line bg-white px-3 py-2.5">
          <p className="text-sm text-title">No pudimos cargar el catálogo. Probá de nuevo</p>
          <BrandButton type="button" variant="secondary" onClick={onReintentar} className="h-7 w-auto px-3 text-xs">
            Reintentar
          </BrandButton>
        </div>
      ) : null}

      <button
        type="button"
        onClick={onVolverABuscar}
        disabled={deshabilitado}
        className="self-start text-[13px] font-medium text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:text-disabled-fg"
      >
        Volver a la búsqueda por texto
      </button>
    </div>
  );
}

export interface CascadaVehiculoProps {
  anio: number | null;
  error?: string;
  deshabilitado?: boolean;
  catalogo?: Pick<CatalogoVehiculos, "marcas" | "modelos" | "versiones">;
  onElegir: (version: VersionVehiculo) => void;
  onVolverABuscar: () => void;
}

export function CascadaVehiculo({
  anio,
  error,
  deshabilitado = false,
  catalogo = catalogoVehiculos,
  onElegir,
  onVolverABuscar,
}: CascadaVehiculoProps) {
  const [estado, setEstado] = useState<EstadoCascada>(ESTADO_CASCADA_INICIAL);
  const controlador = useMemo(
    () => crearControladorCascada({ catalogo, onEstado: setEstado }),
    [catalogo],
  );

  useEffect(() => {
    void controlador.cargarMarcas();
    return () => controlador.cancelar();
  }, [controlador]);

  const anioAnterior = useRef(anio);
  useEffect(() => {
    if (anioAnterior.current === anio) return;
    anioAnterior.current = anio;
    controlador.cambiarAnio(anio);
  }, [controlador, anio]);

  return (
    <VistaCascadaVehiculo
      anio={anio}
      estado={estado}
      error={error}
      deshabilitado={deshabilitado}
      onElegirMarca={(marca) => {
        if (anio !== null) void controlador.elegirMarca(marca, anio);
      }}
      onElegirModelo={(modelo) => {
        if (anio !== null) void controlador.elegirModelo(modelo, anio);
      }}
      onElegirVersion={onElegir}
      onReintentar={() => controlador.reintentar(anio)}
      onVolverABuscar={onVolverABuscar}
    />
  );
}
