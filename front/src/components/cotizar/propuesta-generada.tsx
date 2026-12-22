"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { inicioDelRol } from "../../lib/auth/validation";
import { cn } from "../../lib/cn";
import { textoFecha, textoHora, type PropuestaGenerada as Propuesta } from "../../lib/cotizar/propuesta";
import { BrandButton, brandButtonClass } from "../ui/brand-button";
import { StatusBadge } from "../ui/status-badge";
import { useCotizacion } from "./cotizacion-provider";
import { Encabezado } from "./encabezado";

// «Propuesta generada» (spec ERP-95, 4.2, estado B1). Figma 293:7520 en mobile y 295:4995 en escritorio.

const RESUMEN = "/cotizar/propuesta";

function filas({ cliente, vehiculo, cantidadOpciones, companiaDestacada, generadaEn }: Propuesta): [string, string][] {
  const generada = Date.parse(generadaEn);
  return [
    ["Cliente", cliente],
    ["Vehículo", vehiculo],
    ["Opciones", `${cantidadOpciones} ${cantidadOpciones === 1 ? "opción" : "opciones"} · destacada: ${companiaDestacada}`],
    ["Generada", `${textoFecha(generada)}, ${textoHora(generada)}`],
  ];
}

// Vista pura. Muestra lo que quedó en la propuesta, no la cotización en curso, que el PAS puede haber cambiado.
export function VistaPropuestaGenerada({ propuesta }: { propuesta: Propuesta }) {
  return (
    // En mobile el pie con las dos acciones es fijo: el contenido deja su alto libre.
    <div className="flex flex-col items-start gap-3 pb-28 lg:gap-4 lg:pb-0">
      <StatusBadge estado="success">Generada</StatusBadge>
      <Encabezado titulo="Propuesta generada" />
      <p className="-mt-2 text-sm leading-5 text-slate lg:-mt-3">
        {`La propuesta para ${propuesta.cliente} quedó guardada. Todavía no se envió.`}
      </p>

      <section className="flex w-full flex-col gap-2 rounded-xl border border-line bg-white px-4 py-3 lg:max-w-[560px]">
        <h2 className="text-[15px] font-semibold leading-[22px] text-title">Propuesta</h2>
        <dl className="flex flex-col gap-2">
          {filas(propuesta).map(([clave, valor]) => (
            <div key={clave} className="flex gap-2">
              <dt className="w-[72px] shrink-0 text-[13px] leading-[18px] text-hint">{clave}</dt>
              <dd className="min-w-0 flex-1 break-words text-sm leading-5 text-title">{valor}</dd>
            </div>
          ))}
        </dl>
        <div className="flex items-center gap-3 rounded-lg bg-line-subtle px-3 py-2.5">
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded border border-line bg-white text-[11px] font-medium leading-4 text-slate">
            PDF
          </span>
          <p className="min-w-0 flex-1 break-words text-sm leading-5 text-title">{propuesta.nombreArchivo}</p>
          {/* Enlace común y no `Link`: es una ruta que redirige a un archivo, no una pantalla para precargar. */}
          <a
            href={`/propuestas/${propuesta.id}/pdf`}
            target="_blank"
            rel="noopener"
            className="shrink-0 text-[13px] font-medium leading-[18px] text-link"
          >
            Ver PDF
          </a>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 flex flex-col gap-2 border-t border-line-subtle bg-white px-4 py-3 lg:static lg:flex-row lg:border-0 lg:bg-transparent lg:p-0">
        {/* Enviar llega con ERP-98 (PA-4). */}
        <BrandButton className="h-9 text-[13px] lg:w-auto lg:px-4" disabled>
          {`Enviar a ${propuesta.cliente}`}
        </BrandButton>
        <Link href={inicioDelRol("pas")} className={cn(brandButtonClass({ variant: "secondary" }), "h-9 text-[13px] lg:w-auto lg:px-4")}>
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}

// Lee la última propuesta de la cotización en curso. Sin ninguna, vuelve al resumen.
export function PropuestaGenerada() {
  const { estado } = useCotizacion();
  const router = useRouter();
  const { propuesta } = estado;

  useEffect(() => {
    if (!propuesta) router.replace(RESUMEN);
  }, [propuesta, router]);

  return propuesta ? <VistaPropuestaGenerada propuesta={propuesta} /> : null;
}
