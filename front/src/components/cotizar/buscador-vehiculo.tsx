"use client";

import { useEffect, useMemo, useState } from "react";

import { catalogoVehiculos } from "../../lib/cotizar";
import type { CatalogoVehiculos, VersionVehiculo } from "../../lib/cotizar/catalogo";
import { prepararBusqueda, textoConsultable } from "../../lib/cotizar/normalizar";
import { BrandButton } from "../ui/brand-button";
import { TextField } from "../ui/text-field";
import { CascadaVehiculo } from "./cascada-vehiculo";

export const ESPERA_BUSQUEDA_MS = 300;

export type EstadoValorReferencia =
  | { tipo: "sin_vehiculo" }
  | { tipo: "cargando" }
  | { tipo: "valor"; monto: number }
  | { tipo: "no_disponible" };

interface OpcionesControladorValor {
  catalogo: Pick<CatalogoVehiculos, "valor">;
  onEstado: (estado: EstadoValorReferencia) => void;
}

export function crearControladorValor({ catalogo, onEstado }: OpcionesControladorValor) {
  let secuencia = 0;

  return {
    async consultar(infoauto: number, anio: number) {
      const id = ++secuencia;
      onEstado({ tipo: "cargando" });
      const respuesta = await catalogo.valor(infoauto, anio);
      if (id !== secuencia) return;
      if (respuesta.tipo === "ok" && respuesta.datos !== null && respuesta.datos > 0) {
        onEstado({ tipo: "valor", monto: respuesta.datos });
        return;
      }
      onEstado({ tipo: "no_disponible" });
    },
    limpiar() {
      secuencia += 1;
      onEstado({ tipo: "sin_vehiculo" });
    },
    cancelar() {
      secuencia += 1;
    },
  };
}

export type EstadoBusqueda =
  | { tipo: "inactivo" }
  | { tipo: "buscando" }
  | { tipo: "resultados"; items: VersionVehiculo[] }
  | { tipo: "sin_resultados" }
  | { tipo: "error" };

interface OpcionesControlador {
  catalogo: Pick<CatalogoVehiculos, "buscar">;
  onEstado: (estado: EstadoBusqueda) => void;
  esperaMs?: number;
}

export function crearControladorBusqueda({
  catalogo,
  onEstado,
  esperaMs = ESPERA_BUSQUEDA_MS,
}: OpcionesControlador) {
  let secuencia = 0;
  let temporizador: ReturnType<typeof setTimeout> | null = null;

  const limpiarTemporizador = () => {
    if (temporizador !== null) {
      clearTimeout(temporizador);
      temporizador = null;
    }
  };

  const ejecutar = (texto: string, anio: number | null, demoraMs: number) => {
    limpiarTemporizador();
    const id = ++secuencia;

    if (anio === null) {
      onEstado({ tipo: "inactivo" });
      return;
    }

    const q = prepararBusqueda(texto);
    if (!textoConsultable(q)) {
      onEstado({ tipo: "inactivo" });
      return;
    }

    const consultar = async () => {
      onEstado({ tipo: "buscando" });
      const respuesta = await catalogo.buscar(q, anio);
      if (id !== secuencia) return;
      if (respuesta.tipo === "ok") {
        onEstado(
          respuesta.datos.resultados.length > 0
            ? { tipo: "resultados", items: respuesta.datos.resultados }
            : { tipo: "sin_resultados" },
        );
        return;
      }
      onEstado({ tipo: "error" });
    };

    if (demoraMs <= 0) {
      void consultar();
      return;
    }

    temporizador = setTimeout(() => {
      temporizador = null;
      void consultar();
    }, demoraMs);
  };

  return {
    buscar(texto: string, anio: number | null) {
      ejecutar(texto, anio, esperaMs);
    },
    reintentar(texto: string, anio: number | null) {
      ejecutar(texto, anio, 0);
    },
    cancelar() {
      limpiarTemporizador();
      secuencia += 1;
      onEstado({ tipo: "inactivo" });
    },
  };
}

export interface VistaBuscadorVehiculoProps {
  anio: number | null;
  texto: string;
  version: VersionVehiculo | null;
  estado: EstadoBusqueda;
  error?: string;
  deshabilitado?: boolean;
  onCambiarTexto: (texto: string) => void;
  onElegir: (version: VersionVehiculo) => void;
  onCambiarVehiculo: () => void;
  onReintentar: () => void;
  onAbrirCascada?: () => void;
}

export function VistaBuscadorVehiculo({
  anio,
  texto,
  version,
  estado,
  error,
  deshabilitado = false,
  onCambiarTexto,
  onElegir,
  onCambiarVehiculo,
  onReintentar,
  onAbrirCascada,
}: VistaBuscadorVehiculoProps) {
  if (version !== null) {
    return (
      <div className="flex w-full min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium text-title">Vehículo</span>
        <span className="text-sm font-medium text-title break-words">{version.nombre}</span>
        <div className="flex items-center gap-3">
          {anio !== null ? <span className="text-xs text-hint">Año {anio}</span> : null}
          <button
            type="button"
            onClick={onCambiarVehiculo}
            disabled={deshabilitado}
            className="text-[13px] font-medium text-link underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:text-disabled-fg"
          >
            Cambiar vehículo
          </button>
        </div>
      </div>
    );
  }

  const anioEsValido = anio !== null;
  const faltaTexto = !textoConsultable(prepararBusqueda(texto));

  return (
    <div className="relative w-full min-w-0">
      <TextField
        name="vehiculo"
        label="Vehículo"
        placeholder="Ej: palio 1.4"
        autoComplete="off"
        value={texto}
        disabled={deshabilitado || !anioEsValido}
        error={error}
        hint={!anioEsValido ? "Primero ingresá el año" : faltaTexto ? "Escribí al menos 2 letras" : undefined}
        onChange={(e) => onCambiarTexto(e.target.value)}
      />
      {anioEsValido && estado.tipo !== "inactivo" ? (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-line bg-white py-1 shadow-[0_1px_3px_0_rgba(26,33,43,0.04),0_4px_12px_0_rgba(26,33,43,0.07)]">
          {estado.tipo === "buscando" ? (
            <p role="status" className="px-3 py-2.5 text-sm text-hint">
              Buscando…
            </p>
          ) : null}
          {estado.tipo === "resultados" ? (
            <ul role="listbox" aria-label="Resultados de vehículos">
              {estado.items.map((item) => (
                <li key={item.infoauto} role="option" aria-selected={false}>
                  <button
                    type="button"
                    onClick={() => onElegir(item)}
                    className="w-full px-3 py-2.5 text-left text-sm leading-5 text-title break-words hover:bg-brand-subtle focus-visible:bg-brand-subtle focus-visible:outline-none"
                  >
                    {item.nombre}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {estado.tipo === "sin_resultados" ? (
            <div role="status" className="flex flex-col items-start gap-2 px-3 py-2.5">
              <p className="text-sm text-title">No encontramos ese vehículo</p>
              {onAbrirCascada ? (
                <button
                  type="button"
                  onClick={onAbrirCascada}
                  className="text-[13px] font-medium text-link underline-offset-2 hover:underline"
                >
                  Buscar por marca y modelo
                </button>
              ) : null}
            </div>
          ) : null}
          {estado.tipo === "error" ? (
            <div role="status" className="flex flex-col items-start gap-2 px-3 py-2.5">
              <p className="text-sm text-title">No pudimos buscar. Probá de nuevo</p>
              <BrandButton type="button" variant="secondary" onClick={onReintentar} className="h-7 w-auto px-3 text-xs">
                Reintentar
              </BrandButton>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export interface BuscadorVehiculoProps {
  anio: number | null;
  texto: string;
  version: VersionVehiculo | null;
  error?: string;
  deshabilitado?: boolean;
  catalogo?: CatalogoVehiculos;
  onCambiarTexto: (texto: string) => void;
  onElegir: (version: VersionVehiculo) => void;
  onCambiarVehiculo: () => void;
  onAbrirCascada?: () => void;
}

export function BuscadorVehiculo({
  anio,
  texto,
  version,
  error,
  deshabilitado = false,
  catalogo = catalogoVehiculos,
  onCambiarTexto,
  onElegir,
  onCambiarVehiculo,
  onAbrirCascada,
}: BuscadorVehiculoProps) {
  const [estado, setEstado] = useState<EstadoBusqueda>({ tipo: "inactivo" });
  const [modo, setModo] = useState<"texto" | "cascada">("texto");
  const controlador = useMemo(
    () => crearControladorBusqueda({ catalogo, onEstado: setEstado }),
    [catalogo],
  );
  const enCascada = version === null && modo === "cascada" && anio !== null;

  useEffect(() => () => controlador.cancelar(), [controlador]);

  useEffect(() => {
    if (version !== null || enCascada) {
      controlador.cancelar();
      return;
    }
    controlador.buscar(texto, anio);
  }, [controlador, version, enCascada, texto, anio]);

  if (enCascada) {
    return (
      <CascadaVehiculo
        anio={anio}
        error={error}
        deshabilitado={deshabilitado}
        catalogo={catalogo}
        onElegir={(elegida) => {
          setModo("texto");
          onElegir(elegida);
        }}
        onVolverABuscar={() => setModo("texto")}
      />
    );
  }

  return (
    <VistaBuscadorVehiculo
      anio={anio}
      texto={texto}
      version={version}
      estado={version !== null ? { tipo: "inactivo" } : estado}
      error={error}
      deshabilitado={deshabilitado}
      onCambiarTexto={onCambiarTexto}
      onElegir={onElegir}
      onCambiarVehiculo={onCambiarVehiculo}
      onReintentar={() => controlador.reintentar(texto, anio)}
      onAbrirCascada={() => {
        setModo("cascada");
        onAbrirCascada?.();
      }}
    />
  );
}
