"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { catalogoVehiculos, decodificador as decodificadorPorDefecto } from "../../lib/cotizar";
import type { CatalogoVehiculos, VersionVehiculo } from "../../lib/cotizar/catalogo";
import { procesarPatente, type DecodificadorPatente } from "../../lib/cotizar/decodificador";
import { RAMOS } from "../../lib/cotizar/ramos";
import { fusionarDecodificado, type ValoresFormularioVehiculo, type VehiculoCotizacion } from "../../lib/cotizar/vehiculo";
import { BrandButton } from "../ui/brand-button";
import { TextField } from "../ui/text-field";
import { crearControladorValor, type EstadoValorReferencia } from "./buscador-vehiculo";
import { useCotizacion } from "./cotizacion-provider";
import { EncabezadoVehiculo, FormularioVehiculo, valoresIniciales } from "./formulario-vehiculo";

const BOTON = "h-9 text-[13px] lg:w-auto lg:px-4";
export const ERROR_PATENTE = "La patente no tiene un formato válido";

type EtapaVehiculo = "patente" | "formulario";

interface VistaProps {
  ramo?: string;
  patente: string;
  error?: string;
  decodificando: boolean;
  onCambiarPatente: (valor: string) => void;
  onContinuar: (e: FormEvent) => void;
  onVolver: () => void;
}

// Vista pura de la etapa 1 (se prueba sin navegador, como las demás).
export function VistaCargarVehiculo({ ramo, patente, error, decodificando, onCambiarPatente, onContinuar, onVolver }: VistaProps) {
  return (
    <form noValidate onSubmit={onContinuar} className="flex flex-col items-start gap-3 lg:max-w-[560px] lg:gap-4">
      <EncabezadoVehiculo ramo={ramo} />
      <TextField
        name="patente"
        label="Patente"
        placeholder="AAA111 o AA111AA"
        autoComplete="off"
        autoCapitalize="characters"
        value={patente}
        error={error}
        disabled={decodificando}
        onChange={(e) => onCambiarPatente(e.target.value)}
      />
      <div className="flex w-full flex-col gap-2 lg:flex-row">
        <BrandButton type="submit" className={BOTON} disabled={decodificando}>
          Continuar
        </BrandButton>
        <BrandButton variant="secondary" className={BOTON} onClick={onVolver}>
          Volver
        </BrandButton>
      </div>
    </form>
  );
}

function valoresDe(vehiculo: VehiculoCotizacion): ValoresFormularioVehiculo {
  return {
    version:
      vehiculo.infoauto !== undefined && vehiculo.nombre !== undefined
        ? { infoauto: vehiculo.infoauto, nombre: vehiculo.nombre }
        : null,
    textoBusqueda: vehiculo.nombre ?? "",
    marca: vehiculo.marca ?? "",
    modelo: vehiculo.modelo ?? "",
    anio: String(vehiculo.anio),
    codigoPostal: vehiculo.codigoPostal,
    localidad: vehiculo.localidad,
    sumaAsegurada: vehiculo.sumaAsegurada !== undefined ? String(vehiculo.sumaAsegurada) : "",
    uso: vehiculo.uso,
    gnc: vehiculo.gnc,
    ceroKm: vehiculo.ceroKm,
  };
}

export function estadoValorInicial(cargado: VehiculoCotizacion | null): EstadoValorReferencia {
  return cargado?.sumaAsegurada !== undefined && cargado.sumaAsegurada > 0
    ? { tipo: "valor", monto: cargado.sumaAsegurada }
    : { tipo: "sin_vehiculo" };
}

export function aplicarCambioValor<K extends keyof ValoresFormularioVehiculo>(
  anterior: ValoresFormularioVehiculo,
  campo: K,
  valor: ValoresFormularioVehiculo[K],
): ValoresFormularioVehiculo {
  if (campo === "anio" && anterior.version != null) {
    return { ...anterior, [campo]: valor, version: null, sumaAsegurada: "" };
  }
  return { ...anterior, [campo]: valor };
}

// CU-17 pasos 1 a 3 y paso a la etapa 2. Con un vehículo ya cargado («Volver» desde «Comparar primas»)
// arranca en la etapa 2 con sus datos (ERP-104 RN-11, CU-17 `4b`).
export function CargarVehiculo({
  decodificador = decodificadorPorDefecto,
  catalogo = catalogoVehiculos,
}: {
  decodificador?: DecodificadorPatente;
  catalogo?: CatalogoVehiculos;
}) {
  const { estado, enviar } = useCotizacion();
  const router = useRouter();
  const cliente = estado.cliente;
  const ramo = RAMOS.find((r) => r.id === estado.ramo);
  const cargado = estado.vehiculo;

  const [etapa, setEtapa] = useState<EtapaVehiculo>(cargado ? "formulario" : "patente");
  // Lo escrito en el campo de la etapa 1.
  const [patente, setPatente] = useState("");
  // La patente ya confirmada. Los valores del formulario viven acá para que
  // «Cambiar patente» conserve código postal, uso, GNC, 0 km y suma (SUP-2).
  const [patenteConfirmada, setPatenteConfirmada] = useState(cargado?.patente ?? "");
  const [valores, setValores] = useState<ValoresFormularioVehiculo>(() => (cargado ? valoresDe(cargado) : valoresIniciales(null)));
  const [estadoValor, setEstadoValor] = useState<EstadoValorReferencia>(() => estadoValorInicial(cargado));
  const [error, setError] = useState<string | undefined>();
  const [decodificando, setDecodificando] = useState(false);
  // Un doble toque en «Continuar» no lanza dos decodificaciones, y un pedido
  // en curso no actúa si el PAS ya salió de la pantalla.
  const enCurso = useRef(false);
  const montado = useRef(true);

  const controladorValor = useMemo(
    () =>
      crearControladorValor({
        catalogo,
        onEstado: (nuevo) => {
          setEstadoValor(nuevo);
          if (nuevo.tipo === "valor") {
            setValores((anterior) =>
              anterior.version != null ? { ...anterior, sumaAsegurada: String(nuevo.monto) } : anterior,
            );
          }
        },
      }),
    [catalogo],
  );

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      controladorValor.cancelar();
    };
  }, [controladorValor]);

  // Sin cliente (acceso directo o recarga) no hay a quién cargarle el vehículo (CA-1).
  useEffect(() => {
    if (!cliente) router.replace("/cotizar/asegurado");
  }, [cliente, router]);

  if (!cliente) return null;

  async function continuar(e: FormEvent) {
    e.preventDefault();
    if (enCurso.current) return;
    enCurso.current = true;
    setDecodificando(true);
    const resultado = await procesarPatente(decodificador, patente);
    enCurso.current = false;
    if (!montado.current) return;
    setDecodificando(false);
    if (resultado.tipo === "invalida") {
      setError(ERROR_PATENTE);
      return;
    }
    setError(undefined);
    // `resultado.patente` ya viene normalizada, igual que `patenteConfirmada`.
    const patenteCambio = resultado.patente !== patenteConfirmada;
    if (patenteCambio && resultado.decodificado) {
      controladorValor.limpiar();
    }
    setValores((v) => fusionarDecodificado(v, resultado.decodificado, patenteCambio));
    setPatenteConfirmada(resultado.patente);
    setEtapa("formulario");
  }

  // «Cambiar patente» vuelve a la etapa 1 con la patente actual escrita.
  const editarPatente = () => {
    setPatente(patenteConfirmada);
    setError(undefined);
    setEtapa("patente");
  };

  const volver = () => {
    enviar({ tipo: "quitarVehiculo" });
    router.push("/cotizar/asegurado");
  };

  const cambiarValor = <K extends keyof ValoresFormularioVehiculo>(
    campo: K,
    valor: ValoresFormularioVehiculo[K],
  ) => {
    if (campo === "anio") controladorValor.limpiar();
    setValores((anterior) => aplicarCambioValor(anterior, campo, valor));
  };

  const elegirVersion = (version: VersionVehiculo) => {
    setValores((anterior) => ({ ...anterior, version, textoBusqueda: version.nombre, sumaAsegurada: "" }));
    const anioTexto = valores.anio.trim();
    const anioNumerico = /^\d{4}$/.test(anioTexto) ? Number(anioTexto) : null;
    if (anioNumerico !== null) {
      void controladorValor.consultar(version.infoauto, anioNumerico);
    } else {
      controladorValor.limpiar();
    }
  };

  const cambiarVehiculo = () => {
    controladorValor.limpiar();
    setValores((anterior) => ({ ...anterior, version: null, textoBusqueda: "", sumaAsegurada: "" }));
  };

  if (etapa === "formulario") {
    return (
      <FormularioVehiculo
        ramo={ramo?.nombre}
        patente={patenteConfirmada}
        valores={valores}
        estadoValor={estadoValor}
        catalogo={catalogo}
        onCambiarValor={cambiarValor}
        onElegirVersion={elegirVersion}
        onCambiarVehiculo={cambiarVehiculo}
        onEditarPatente={editarPatente}
        onVolver={volver}
      />
    );
  }

  return (
    <VistaCargarVehiculo
      ramo={ramo?.nombre}
      patente={patente}
      error={error}
      decodificando={decodificando}
      onCambiarPatente={setPatente}
      onContinuar={continuar}
      onVolver={volver}
    />
  );
}
