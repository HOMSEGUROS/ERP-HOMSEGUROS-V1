"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "../../lib/cn";
import { generarPropuesta } from "../../lib/cotizar/generacion";
import {
  compararPrecios,
  MAX_COMENTARIO,
  planesMarcados,
  resumenDePropuesta,
  textoCambio,
  textoDocumento,
  textoFecha,
  textoHora,
  textoSumaEstimada,
  textoUsoYLugar,
  textoVehiculo,
  TEXTO_ROTULO,
  validarComentario,
  type CambioDePrecio,
  type ResumenPropuesta as Resumen,
} from "../../lib/cotizar/propuesta";
import { generarPropuestaAccion } from "../../lib/cotizar/propuestas.acciones";
import { formatearPrima } from "../../lib/cotizar/resultado";
import { BrandButton } from "../ui/brand-button";
import { claseCampo } from "../ui/field-style";
import { useCotizacion } from "./cotizacion-provider";
import { Encabezado } from "./encabezado";
import { EnlaceCotizar } from "./enlace-cotizar";

// «Resumen de propuesta» (spec ERP-95, 4.1 y 4.2). Estados A1 a A6: Figma 293:6374, 293:6537, 293:6700, 293:6863,
// 293:7026 y 293:7191 en mobile, 295:3800, 295:3970, 295:4140, 295:4310, 295:4480 y 295:4652 en escritorio.

const RESULTADO = "/cotizar/resultado";
const ASEGURADO = "/cotizar/asegurado";
const VEHICULO = "/cotizar/vehiculo";
const GENERADA = "/cotizar/propuesta/generada";

const ID_COMENTARIO = "comentario";
const ID_AYUDA = "comentario-ayuda";

export type FaseGeneracion =
  | { tipo: "lista" }
  | { tipo: "generando" }
  | { tipo: "error" }
  // Los precios nuevos ya están en el resumen: acá queda qué cambió.
  | { tipo: "cambiaron"; cambios: CambioDePrecio[] };

interface BloqueProps {
  titulo: string;
  corregir?: { href: string; de: string; deshabilitado: boolean };
  className?: string;
  children: ReactNode;
}

function Bloque({ titulo, corregir, className, children }: BloqueProps) {
  return (
    <section className={cn("flex w-full min-w-0 flex-col gap-2 rounded-xl border border-line bg-white px-4 py-3", className)}>
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 text-[15px] font-semibold leading-[22px] text-title">{titulo}</h2>
        {corregir && (
          <EnlaceCotizar
            href={corregir.href}
            texto="Corregir datos"
            etiqueta={`Corregir datos ${corregir.de}`}
            deshabilitado={corregir.deshabilitado}
            className="shrink-0"
          />
        )}
      </div>
      {children}
    </section>
  );
}

// El aviso de A5 y A6. Toma el foco al aparecer: en mobile el botón está al pie y el aviso arriba, fuera de la vista.
function AvisoGeneracion({ fase }: { fase: Extract<FaseGeneracion, { tipo: "error" | "cambiaron" }> }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), [fase]);
  const error = fase.tipo === "error";
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className={cn(
        "flex w-full scroll-mt-20 flex-col gap-1.5 rounded-lg border p-3 text-[13px] leading-[18px] outline-none lg:w-[calc(50%-0.5rem)]",
        error ? "border-danger-border bg-danger-bg text-danger" : "border-warning-border bg-warning-bg text-warning-fg",
      )}
    >
      <p className="font-medium">
        {error ? "No pudimos generar el PDF. No se guardó ninguna propuesta." : "Los precios cambiaron. Revisalos y volvé a generar el PDF."}
      </p>
      {!error && fase.cambios.map((cambio, i) => <p key={i}>{textoCambio(cambio)}</p>)}
    </div>
  );
}

interface VistaProps {
  resumen: Resumen;
  // Lo que escribió el PAS, tal cual: puede pasar el tope.
  comentario: string;
  nombrePas: string;
  // La fecha que se ve en la vista previa, ya formateada.
  fecha: string;
  fase: FaseGeneracion;
  onComentario: (texto: string) => void;
  onGenerar: () => void;
}

const TEXTO_BOTON: Record<FaseGeneracion["tipo"], string> = {
  lista: "Generar PDF",
  generando: "Generando PDF…",
  error: "Reintentar",
  cambiaron: "Generar PDF",
};

// Vista pura: no sabe del estado ni de la navegación. La prueban los tests por estado.
export function VistaResumenPropuesta({ resumen, comentario, nombrePas, fecha, fase, onComentario, onGenerar }: VistaProps) {
  const { cliente, vehiculo, opciones, cotizadaEn } = resumen;
  const largo = !validarComentario(comentario).ok;
  const generando = fase.tipo === "generando";
  return (
    // En mobile el pie de «Generar PDF» es fijo: el contenido deja su alto libre.
    <div className="flex flex-col items-start gap-3 pb-16 lg:gap-4 lg:pb-0">
      <Encabezado volver={{ href: RESULTADO, texto: "‹ Volver a elegir", deshabilitado: generando }} titulo="Resumen de propuesta" />
      {/* 4 px bajo el título, como en el frame: compensa el espacio entre hijos de la columna. */}
      <p className="-mt-2 text-sm leading-5 text-slate lg:-mt-3">Revisá los datos antes de generar el PDF para el cliente.</p>
      {(fase.tipo === "error" || fase.tipo === "cambiaron") && <AvisoGeneracion fase={fase} />}

      <div className="grid w-full gap-3 lg:grid-cols-2 lg:gap-4">
        <Bloque titulo="Cliente" corregir={{ href: ASEGURADO, de: "del cliente", deshabilitado: generando }}>
          <p className="text-sm font-medium leading-5 text-title">{cliente.nombre}</p>
          <p className="text-[13px] leading-[18px] text-slate">{`${textoDocumento(cliente)} · Asegurado y tomador`}</p>
        </Bloque>
        <Bloque titulo="Vehículo" corregir={{ href: VEHICULO, de: "del vehículo", deshabilitado: generando }}>
          <p className="text-sm font-medium leading-5 text-title">{textoVehiculo(vehiculo)}</p>
          <p className="text-[13px] leading-[18px] text-slate">{textoUsoYLugar(vehiculo)}</p>
        </Bloque>

        <Bloque titulo="Opciones para el cliente" className="gap-3 self-start">
          <ul className="flex flex-col gap-3">
            {opciones.map((opcion, i) => (
              <li key={i} className="flex flex-col gap-0.5">
                <p className="text-[11px] font-medium uppercase leading-4 tracking-[0.6px] text-primary-deep">{TEXTO_ROTULO[opcion.rotulo]}</p>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-5 text-title">{opcion.compania}</p>
                    <p className="text-[13px] leading-[18px] text-slate">{opcion.cobertura}</p>
                    <p className="text-[13px] leading-[18px] text-slate">{`Suma estimada: ${textoSumaEstimada(opcion.sumaEstimada)}`}</p>
                    <p className="text-xs leading-4 text-hint">{`Cotizada a las ${textoHora(cotizadaEn)}`}</p>
                  </div>
                  <p className="shrink-0 whitespace-nowrap text-sm font-medium leading-5 text-title">
                    {`${formatearPrima(opcion.prima, opcion.moneda)} / mes`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-xs leading-4 text-hint">Precio por mes: prima comercial + recargos + impuestos.</p>
        </Bloque>

        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          <Bloque titulo="Vista previa del PDF">
            <div className="flex items-center gap-3 rounded-lg border border-line px-3 py-3">
              <Image src="/hom-logo.png" alt="HOM, Profesionales en Seguros" width={216} height={73} className="h-9 w-auto shrink-0" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-[13px] font-medium leading-[18px] text-title">Propuesta de seguro automotor</p>
                <p className="text-xs leading-4 text-hint">{`${fecha} · PAS ${nombrePas}`}</p>
              </div>
            </div>
            <p className="text-xs leading-4 text-hint">Plantilla fija. El logo es el de HOM.</p>
          </Bloque>

          <div className="flex flex-col gap-1">
            <label htmlFor={ID_COMENTARIO} className="mb-0.5 text-[13px] font-medium leading-[18px] text-title">
              Comentario para el cliente (opcional)
            </label>
            {/* Sin `maxLength`: pasarse del tope se avisa, no se corta lo escrito (A3). */}
            <textarea
              id={ID_COMENTARIO}
              name="comentario"
              value={comentario}
              onChange={(e) => onComentario(e.target.value)}
              disabled={generando}
              placeholder="Ej.: Te recomiendo la opción destacada por precio y cobertura."
              aria-invalid={largo ? true : undefined}
              aria-describedby={ID_AYUDA}
              className={claseCampo(largo, "field-sizing-content h-auto min-h-[98px] w-full resize-none py-2 leading-5")}
            />
            <div className={cn("flex items-start gap-2 text-xs leading-4", largo ? "text-danger" : "text-hint")}>
              <p id={ID_AYUDA} role="status" className="min-w-0 flex-1">
                {largo
                  ? `Superaste el máximo de ${MAX_COMENTARIO} caracteres. Acortá el comentario para generar el PDF.`
                  : "Aparece en el PDF, debajo de las opciones."}
              </p>
              <span className="shrink-0">{`${comentario.length}/${MAX_COMENTARIO}`}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-line-subtle bg-white px-4 py-3 lg:static lg:border-0 lg:bg-transparent lg:p-0">
        <BrandButton className="h-9 text-[13px] lg:w-auto lg:px-4" disabled={largo || generando} onClick={onGenerar}>
          {TEXTO_BOTON[fase.tipo]}
        </BrandButton>
      </div>
    </div>
  );
}

// Lee la cotización en curso. Sin planes elegidos no hay propuesta y vuelve a la comparación (RN-1, CA-2).
export function ResumenPropuesta({ nombrePas }: { nombrePas: string }) {
  const { estado, enviar } = useCotizacion();
  const router = useRouter();
  const [fecha] = useState(() => textoFecha(Date.now()));
  const [fase, setFase] = useState<FaseGeneracion>({ tipo: "lista" });
  const enPantalla = useRef(false);
  const { comentario = "", ...cotizacion } = estado;
  // El comentario se valida aparte: uno demasiado largo no impide ver el resumen.
  const resultado = resumenDePropuesta(cotizacion);
  const falta = !resultado.ok;

  useEffect(() => {
    if (falta) router.replace(RESULTADO);
  }, [falta, router]);

  useEffect(() => {
    enPantalla.current = true;
    return () => {
      enPantalla.current = false;
    };
  }, []);

  if (!resultado.ok) return null;

  async function generar() {
    const { cliente, vehiculo } = estado;
    if (!cliente || !vehiculo) return;
    setFase({ tipo: "generando" });
    const respuesta = await generarPropuesta(estado, generarPropuestaAccion);
    // Una propuesta ya guardada se anota aunque el PAS se haya ido: la próxima de esta cotización la reemplaza (RN-8).
    if (respuesta.tipo === "ok") {
      enviar({ tipo: "propuestaGenerada", para: cliente, dniConductor: estado.dniConductor, propuesta: respuesta.propuesta });
    }
    if (!enPantalla.current) return;
    switch (respuesta.tipo) {
      // Sigue en «Generando PDF…» hasta que cambia la pantalla: el botón no se vuelve a habilitar.
      case "ok":
        return router.push(GENERADA);
      case "cambiaron": {
        const { planes, cambios } = respuesta;
        const { seleccion } = compararPrecios(planesMarcados(estado), planes);
        enviar({ tipo: "guardarResultado", para: vehiculo, resultado: { tipo: "ok", planes }, en: Date.now(), seleccion });
        return setFase({ tipo: "cambiaron", cambios });
      }
      case "error":
        return setFase({ tipo: "error" });
    }
  }

  return (
    <VistaResumenPropuesta
      resumen={resultado.resumen}
      comentario={comentario}
      nombrePas={nombrePas}
      fecha={fecha}
      fase={fase}
      onGenerar={() => void generar()}
      onComentario={(texto) => enviar({ tipo: "escribirComentario", texto })}
    />
  );
}
