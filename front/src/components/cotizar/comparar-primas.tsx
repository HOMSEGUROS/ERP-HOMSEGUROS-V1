"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { cotizadorVehiculo } from "../../lib/cotizar";
import { alEntrar, destacada as calcularDestacada, vistaDeComparacion, type VistaComparacion } from "../../lib/cotizar/comparacion";
import { consultarCotizacion } from "../../lib/cotizar/consulta";
import { nombreCompania } from "../../lib/cotizar/resultado";
import { BrandButton } from "../ui/brand-button";
import { useCotizacion } from "./cotizacion-provider";
import { Encabezado } from "./encabezado";
import { VistaTarjetaCompania, type TarjetaVisible } from "./tarjeta-compania";

// «Comparar primas» (spec ERP-104, 4.1 y 4.2; Figma 212:2854, 212:3106, 212:3256, 212:3525, 212:3650 en mobile
// y 212:3860, 212:4120, 212:4274, 212:4551, 212:4680 en escritorio). Textos de SUP-9.

const PROPUESTA = "/cotizar/propuesta";
const ASEGURADO = "/cotizar/asegurado";

interface VistaProps {
  vista: VistaComparacion;
  seleccion: readonly string[];
  // Clave del plan marcado más barato. null cuando no hay ninguno marcable marcado (RN-7).
  destacada: string | null;
  // Se consulta de nuevo porque las cotizaciones vencieron (CU-18 caso E).
  caducado: boolean;
  onAlternarPlan: (clave: string) => void;
  onReintentar: () => void;
  onArmarPropuesta: () => void;
  onVolver: () => void;
}

function tarjetasDe(vista: VistaComparacion): TarjetaVisible[] {
  if (vista.tipo === "comparacion") return vista.tarjetas;
  return vista.companias.map((id) => ({ estado: "cargando", nombre: nombreCompania(id) }));
}

// Vista pura: no sabe del hub ni de la navegación. La prueban los tests por estado.
export function VistaCompararPrimas({ vista, seleccion, destacada, caducado, onAlternarPlan, onReintentar, onArmarPropuesta, onVolver }: VistaProps) {
  const ningunaCotiza = vista.tipo === "comparacion" && vista.ningunaCotiza;
  return (
    // En mobile el pie de «Armar propuesta» es fijo: el contenido deja su alto libre.
    <div className="flex flex-col items-start gap-3 pb-16 lg:gap-4 lg:pb-0">
      <Encabezado volver={{ href: ASEGURADO, texto: "‹ Volver", onClick: onVolver }} titulo="Comparar primas" />
      {/* El frame de «Ninguna cotiza» no lleva subtítulo ni nota (212:3525, 212:4551). */}
      {!ningunaCotiza && (
        // 4 px bajo el título, como en el frame: compensa el espacio entre hijos de la columna.
        <div className="-mt-2 flex flex-col gap-1 lg:-mt-3 lg:max-w-[560px]">
          <p className="text-sm leading-5 text-slate">Marcá una o más cotizaciones. La de menor precio queda destacada y el resto, como alternativa.</p>
          <p className="text-xs leading-4 text-hint">Precio por mes: prima comercial + recargos + impuestos.</p>
        </div>
      )}
      {caducado && vista.tipo === "cargando" && (
        <p role="status" className="w-full rounded-lg border border-warning-border bg-warning-bg p-3 text-[13px] font-medium leading-[18px] text-warning-fg lg:max-w-[560px]">
          Los precios caducaron. Estamos consultando de nuevo a las compañías.
        </p>
      )}
      {ningunaCotiza && (
        <div role="status" className="flex w-full flex-col gap-1 rounded-xl bg-line-subtle p-4 text-center text-sm leading-5 lg:max-w-[560px] lg:p-6">
          <p className="font-medium text-title">Ninguna compañía devolvió una cotización.</p>
          <p className="text-slate">Reintentá desde cada tarjeta o corregí el vehículo con «Volver».</p>
        </div>
      )}
      <div className="grid w-full items-start gap-2 lg:grid-cols-2 lg:gap-4">
        {tarjetasDe(vista).map((tarjeta) => (
          <VistaTarjetaCompania
            key={tarjeta.nombre}
            tarjeta={tarjeta}
            seleccion={seleccion}
            destacada={destacada}
            onAlternarPlan={onAlternarPlan}
            onReintentar={onReintentar}
          />
        ))}
      </div>
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-line-subtle bg-white px-4 py-3 lg:static lg:border-0 lg:bg-transparent lg:p-0">
        {/* Sin un plan marcado no hay propuesta (RN-7): `destacada` existe solo con uno marcado. */}
        <BrandButton className="h-9 text-[13px] lg:w-auto lg:px-4" disabled={destacada === null} onClick={onArmarPropuesta}>
          Armar propuesta
        </BrandButton>
      </div>
    </div>
  );
}

// Lee la cotización en curso y consulta al hub. Sin resultado consulta una sola vez (`consultarCotizacion`, RN-16).
// «Reintentar» quita el resultado y así sale una sola consulta nueva a todas las compañías (RN-15).
export function CompararPrimas() {
  const { estado, enviar } = useCotizacion();
  const router = useRouter();
  const { cliente, vehiculo, resultado, seleccion = [] } = estado;
  // Qué hacer con el resultado con el que se llegó (spec 4.1, paso 3). Se decide una vez por montaje: si se decidiera
  // con cada resultado, una falla recién guardada volvería a consultar sola (SUP-18 vale solo al entrar).
  const [entrada] = useState(() => ({ accion: alEntrar(estado, Date.now()), resultado }));
  const [caducado, setCaducado] = useState(entrada.accion === "caducado");
  // Un resultado vencido o una falla de la consulta entera no se muestra mientras el efecto de abajo lo quita.
  const visible = entrada.accion !== "mostrar" && resultado === entrada.resultado ? undefined : resultado;
  // «Volver» quita el vehículo y navega: sin esta marca, la redirección de abajo (hay cliente pero no vehículo)
  // pisaría esa navegación y llevaría al formulario del vehículo. Se conserva el destino de ERP-330 hasta la rebanada 7.
  const saliendo = useRef(false);

  useEffect(() => {
    if (saliendo.current) return;
    if (!cliente) router.replace(ASEGURADO);
    else if (!vehiculo) router.replace("/cotizar/vehiculo");
  }, [cliente, vehiculo, router]);

  useEffect(() => {
    if (entrada.accion !== "mostrar" && entrada.resultado) enviar({ tipo: "quitarResultado" });
  }, [entrada, enviar]);

  useEffect(() => {
    if (!vehiculo || resultado) return;
    void consultarCotizacion(vehiculo, cotizadorVehiculo).then((respuesta) => {
      if (!respuesta) return;
      enviar({ tipo: "guardarResultado", para: vehiculo, resultado: respuesta, en: Date.now() });
      setCaducado(false);
    });
  }, [vehiculo, resultado, enviar]);

  if (!cliente || !vehiculo) return null;

  return (
    <VistaCompararPrimas
      vista={vistaDeComparacion(visible)}
      seleccion={seleccion}
      destacada={calcularDestacada(visible, seleccion)}
      caducado={caducado}
      onAlternarPlan={(clave) => enviar({ tipo: "alternarPlan", clave })}
      onReintentar={() => enviar({ tipo: "quitarResultado" })}
      onArmarPropuesta={() => router.push(PROPUESTA)}
      onVolver={() => {
        saliendo.current = true;
        enviar({ tipo: "quitarVehiculo" });
      }}
    />
  );
}
