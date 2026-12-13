"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { destacada, planesElegidos, type PlanElegido } from "../../lib/cotizar/comparacion";
import { formatearPrima } from "../../lib/cotizar/resultado";
import { cn } from "../../lib/cn";
import { brandButtonClass } from "../ui/brand-button";
import { useCotizacion } from "./cotizacion-provider";
import { Encabezado } from "./encabezado";

// Pantalla provisoria de la propuesta (ERP-104, SUP-14; Figma «Próximo paso (provisoria) · Con selección»,
// 212:3772 y 212:4806): muestra las cotizaciones elegidas hasta que exista armar la propuesta (ERP-95).

const RESULTADO = "/cotizar/resultado";

interface VistaProps {
  elegidos: PlanElegido[];
  // Clave del plan elegido más barato (RN-8).
  destacada: string | null;
}

// Vista pura. La destacada va primero, como en el frame; las alternativas siguen en el orden de la respuesta.
export function VistaPropuestaProvisoria({ elegidos, destacada }: VistaProps) {
  const filas = [...elegidos.filter((p) => p.clave === destacada), ...elegidos.filter((p) => p.clave !== destacada)];
  return (
    <div className="flex flex-col items-start gap-3 lg:max-w-[560px] lg:gap-4">
      <Encabezado titulo="Cotizaciones elegidas" />
      <ul className="flex w-full flex-col gap-3 rounded-xl border border-line bg-white p-4">
        {filas.map((plan) => (
          <li key={plan.clave} className="flex flex-col gap-0.5">
            <p className="text-[11px] font-medium uppercase leading-4 tracking-[0.6px] text-primary-deep">
              {plan.clave === destacada ? "Opción destacada" : "Alternativa"}
            </p>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-5 text-title">{plan.compania}</p>
                <p className="text-[13px] leading-[18px] text-slate">{plan.cobertura}</p>
              </div>
              <p className="shrink-0 whitespace-nowrap text-sm font-medium leading-5 text-title">
                {`${formatearPrima(plan.prima, plan.moneda)} / mes`}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-sm leading-5 text-slate">Armar la propuesta viene en el próximo paso, que todavía no está disponible.</p>
      <Link href={RESULTADO} className={cn(brandButtonClass({ variant: "secondary" }), "h-9 text-[13px] lg:w-auto lg:px-4")}>
        Volver
      </Link>
    </div>
  );
}

// Lee la selección de la cotización en curso. Sin planes elegidos no hay nada que mostrar y vuelve a la comparación.
export function PropuestaProvisoria() {
  const { estado } = useCotizacion();
  const router = useRouter();
  const elegidos = planesElegidos(estado.resultado, estado.seleccion);
  const sinSeleccion = elegidos.length === 0;

  useEffect(() => {
    if (sinSeleccion) router.replace(RESULTADO);
  }, [sinSeleccion, router]);

  if (sinSeleccion) return null;

  return <VistaPropuestaProvisoria elegidos={elegidos} destacada={destacada(estado.resultado, estado.seleccion)} />;
}
