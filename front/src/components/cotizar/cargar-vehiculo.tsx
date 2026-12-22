"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { catalogoVehiculos } from "../../lib/cotizar";
import type { CatalogoVehiculos, VersionVehiculo } from "../../lib/cotizar/catalogo";
import { RAMOS } from "../../lib/cotizar/ramos";
import type { ValoresFormularioVehiculo, VehiculoCotizacion } from "../../lib/cotizar/vehiculo";
import { crearControladorValor, type EstadoValorReferencia } from "./buscador-vehiculo";
import { useCotizacion } from "./cotizacion-provider";
import { FormularioVehiculo, valoresIniciales } from "./formulario-vehiculo";

function valoresDe(vehiculo: VehiculoCotizacion): ValoresFormularioVehiculo {
  return {
    patente: vehiculo.patente,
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

// CU-17 pasos 1 a 3 en una sola pantalla (ERP-334). Con un vehículo ya cargado («Volver» desde
// «Comparar primas») el formulario abre con sus datos (ERP-104 RN-11, CU-17 `4b`).
export function CargarVehiculo({ catalogo = catalogoVehiculos }: { catalogo?: CatalogoVehiculos }) {
  const { estado, enviar } = useCotizacion();
  const router = useRouter();
  const cliente = estado.cliente;
  const ramo = RAMOS.find((r) => r.id === estado.ramo);
  const cargado = estado.vehiculo;

  const [valores, setValores] = useState<ValoresFormularioVehiculo>(() => ({
    ...(cargado ? valoresDe(cargado) : valoresIniciales()),
    dniConductor: estado.dniConductor ?? "",
  }));
  const [estadoValor, setEstadoValor] = useState<EstadoValorReferencia>(() => estadoValorInicial(cargado));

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

  useEffect(() => () => controladorValor.cancelar(), [controladorValor]);

  // Sin cliente (acceso directo o recarga) no hay a quién cargarle el vehículo (CA-1).
  useEffect(() => {
    if (!cliente) router.replace("/cotizar/asegurado");
  }, [cliente, router]);

  if (!cliente) return null;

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

  return (
    <FormularioVehiculo
      ramo={ramo?.nombre}
      valores={valores}
      estadoValor={estadoValor}
      catalogo={catalogo}
      onCambiarValor={cambiarValor}
      onElegirVersion={elegirVersion}
      onCambiarVehiculo={cambiarVehiculo}
      onVolver={volver}
    />
  );
}
