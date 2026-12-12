"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

import { cotizadorVehiculo } from "../../lib/cotizar";
import { consultarCotizacion } from "../../lib/cotizar/consulta";
import type { PlanCotizado } from "../../lib/cotizar/hub";
import {
  COMPANIAS_CONSULTADAS,
  formatearFecha,
  formatearPrima,
  formatearVigencia,
  nombreCompania,
  vistaDeResultado,
  type VistaResultado,
} from "../../lib/cotizar/resultado";
import { formatearSumaAsegurada, NOMBRE_USO, type VehiculoCotizacion } from "../../lib/cotizar/vehiculo";
import { cn } from "../../lib/cn";
import { BrandButton } from "../ui/brand-button";
import { useCotizacion } from "./cotizacion-provider";
import { Encabezado } from "./encabezado";

// Pantalla provisoria del resultado (ERP-330, Figma página «Temporales (reemplaza ERP-104)»): muestra lo que
// respondió el hub para el vehículo cargado. La reemplaza la comparación de cotizaciones (ERP-104).

const BOTON = "h-12 lg:h-9 lg:w-auto lg:px-4 lg:text-[13px]";

type Tono = "exito" | "error" | "neutro" | "consultando";

const TONOS: Record<Tono, string> = {
  exito: "border-success-border bg-success-bg text-success-fg",
  error: "border-danger-border bg-danger-bg text-danger",
  neutro: "border-line bg-line-subtle text-slate",
  consultando: "border-focus bg-brand-subtle text-primary-deep",
};

function Etiqueta({ tono, children }: { tono: Tono; children: ReactNode }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", TONOS[tono])}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

// El motivo de la compañía termina en punto y, si falta, se usa uno genérico.
function motivo(plan: PlanCotizado): string {
  const texto = (plan.error ?? "").trim() || "Sin respuesta del proveedor";
  return texto.endsWith(".") ? texto : `${texto}.`;
}

function vigencia(plan: PlanCotizado): string | null {
  return formatearVigencia(plan.vigenciaDesde, plan.vigenciaHasta);
}

function Aviso({ children }: { children: ReactNode }) {
  return <p className="w-full rounded-xl border border-warning-border bg-warning-bg p-3 text-sm leading-5 text-warning-fg">{children}</p>;
}

function agruparPorCompania(planes: PlanCotizado[]): Array<{ proveedorId: string; planes: PlanCotizado[] }> {
  const grupos = new Map<string, PlanCotizado[]>();
  for (const plan of planes) grupos.set(plan.proveedorId, [...(grupos.get(plan.proveedorId) ?? []), plan]);
  return [...grupos].map(([proveedorId, delGrupo]) => ({ proveedorId, planes: delGrupo }));
}

function FilaError({ plan, prefijo }: { plan: PlanCotizado; prefijo: string }) {
  return (
    <>
      <Etiqueta tono="error">Error</Etiqueta>
      <span className="text-sm leading-5 text-danger">{`${prefijo} ${motivo(plan)}`}</span>
    </>
  );
}

// Mobile: una tarjeta por compañía con sus planes.
function TarjetasDePlanes({ planes, prefijoError, conContador }: { planes: PlanCotizado[]; prefijoError: string; conContador: boolean }) {
  return (
    <div className="flex w-full flex-col gap-3 lg:hidden">
      {agruparPorCompania(planes).map(({ proveedorId, planes: delGrupo }) => {
        const cotizados = delGrupo.filter((p) => p.error === undefined);
        return (
          <section key={proveedorId} className="w-full overflow-hidden rounded-xl border border-line bg-white">
            <header className="flex items-center justify-between gap-2 p-4">
              <h2 className="text-base font-semibold leading-6 text-title">{nombreCompania(proveedorId)}</h2>
              {conContador && <Etiqueta tono="exito">{`${cotizados.length} ${cotizados.length === 1 ? "plan" : "planes"}`}</Etiqueta>}
            </header>
            <ul>
              {delGrupo.map((plan, i) =>
                plan.error === undefined ? (
                  <li key={i} className="flex items-start justify-between gap-3 border-t border-line px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-5 text-title">{plan.cobertura}</p>
                      {vigencia(plan) && <p className="text-xs leading-4 text-slate">{vigencia(plan)}</p>}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs leading-4 text-hint">Prima</p>
                      <p className="text-base font-semibold leading-6 text-title">{formatearPrima(plan.prima, plan.moneda)}</p>
                    </div>
                  </li>
                ) : (
                  <li key={i} className="flex items-start gap-2 border-t border-line px-4 py-3">
                    <FilaError plan={plan} prefijo={prefijoError} />
                  </li>
                ),
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

// Escritorio: una tabla con una fila por plan.
function TablaDePlanes({ planes, prefijoError }: { planes: PlanCotizado[]; prefijoError: string }) {
  const columna = "px-4 py-2 text-left text-xs font-normal uppercase leading-4 text-slate";
  return (
    <div className="hidden w-full overflow-hidden rounded-xl border border-line bg-white lg:block">
      <table className="w-full border-collapse text-sm leading-5 text-title">
        <thead className="bg-line-subtle">
          <tr>
            <th className={columna}>Compañía</th>
            <th className={columna}>Cobertura</th>
            <th className={cn(columna, "text-right")}>Prima</th>
            <th className={columna}>Vigencia desde</th>
            <th className={columna}>Vigencia hasta</th>
          </tr>
        </thead>
        <tbody>
          {planes.map((plan, i) => (
            <tr key={i} className="border-t border-line">
              <td className="px-4 py-3">{nombreCompania(plan.proveedorId)}</td>
              {plan.error === undefined ? (
                <>
                  <td className="px-4 py-3">{plan.cobertura}</td>
                  <td className="px-4 py-3 text-right">{formatearPrima(plan.prima, plan.moneda)}</td>
                  <td className="px-4 py-3">{formatearFecha(plan.vigenciaDesde) ?? "—"}</td>
                  <td className="px-4 py-3">{formatearFecha(plan.vigenciaHasta) ?? "—"}</td>
                </>
              ) : (
                <td colSpan={4} className="px-4 py-3">
                  <span className="flex items-center gap-2">
                    <FilaError plan={plan} prefijo={prefijoError} />
                  </span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Planes({ planes, prefijoError, conContador }: { planes: PlanCotizado[]; prefijoError: string; conContador: boolean }) {
  return (
    <>
      <TarjetasDePlanes planes={planes} prefijoError={prefijoError} conContador={conContador} />
      <TablaDePlanes planes={planes} prefijoError={prefijoError} />
    </>
  );
}

function Cargando() {
  return (
    <section role="status" className="flex w-full flex-col gap-3 rounded-xl bg-line-subtle p-4">
      <p className="text-sm font-medium leading-5 text-title">Consultando a las compañías…</p>
      <div aria-hidden="true" className="h-1 w-full overflow-hidden rounded-full bg-line">
        <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
      </div>
      <p className="text-[13px] leading-5 text-slate">Puede tardar hasta 30 segundos. No cierres esta pantalla.</p>
      {COMPANIAS_CONSULTADAS.map((id) => (
        <div key={id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2.5">
          <span className="text-sm leading-5 text-title">{nombreCompania(id)}</span>
          <Etiqueta tono="consultando">Consultando…</Etiqueta>
        </div>
      ))}
    </section>
  );
}

function NingunaRespondio() {
  return (
    <section className="flex w-full flex-col gap-3 rounded-xl bg-line-subtle p-4">
      <p className="text-sm leading-5 text-slate">Ninguna compañía respondió. Probá de nuevo en unos minutos.</p>
      {COMPANIAS_CONSULTADAS.map((id) => (
        <div key={id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2.5">
          <span className="text-sm leading-5 text-title">{nombreCompania(id)}</span>
          <Etiqueta tono="neutro">Sin respuesta</Etiqueta>
        </div>
      ))}
    </section>
  );
}

function Cuerpo({ vista }: { vista: VistaResultado }) {
  switch (vista.tipo) {
    case "cargando":
      return <Cargando />;
    case "con_planes":
      return <Planes planes={vista.planes} prefijoError="Un plan no se pudo cotizar." conContador />;
    case "parcial":
      return (
        <>
          <Aviso>Algunas cotizaciones no llegaron. Podés ver las que respondieron o reintentar.</Aviso>
          <Planes planes={vista.planes} prefijoError="Un plan no se pudo cotizar." conContador={false} />
        </>
      );
    case "error_compania":
      return <Planes planes={vista.planes} prefijoError="No pudo cotizar." conContador={false} />;
    case "ninguna":
      return <NingunaRespondio />;
    case "sin_conexion":
      return <Aviso>No pudimos completar la consulta. Puede ser la conexión o que se agotó el tiempo de espera. Probá de nuevo.</Aviso>;
  }
}

interface VistaProps {
  cliente: string;
  vehiculo: VehiculoCotizacion;
  vista: VistaResultado;
  onReintentar: () => void;
  onVolver: () => void;
}

// Vista pura: no sabe de la navegación ni del hub. La prueban los tests por estado.
export function VistaResultadoCotizacion({ cliente, vehiculo, vista, onReintentar, onVolver }: VistaProps) {
  const sePuedeReintentar = vista.tipo !== "cargando" && vista.tipo !== "con_planes";
  return (
    <div className="flex flex-col items-start gap-3 lg:max-w-[860px] lg:gap-4">
      <Encabezado titulo="Resultado de la cotización" />
      <p className="text-base font-medium leading-6 text-title">{cliente}</p>
      <section className="flex w-full flex-col gap-0.5 rounded-xl border border-line bg-white p-4">
        <p className="text-xs leading-4 text-hint">Vehículo consultado</p>
        <p className="text-sm font-medium leading-5 text-title">{`${vehiculo.patente} · ${vehiculo.marca} ${vehiculo.modelo} · ${vehiculo.anio}`}</p>
        <p className="text-[13px] leading-5 text-slate">
          {`${vehiculo.localidad} (${vehiculo.codigoPostal}) · ${NOMBRE_USO[vehiculo.uso]} · Suma asegurada ${formatearSumaAsegurada(vehiculo.sumaAsegurada)}`}
        </p>
      </section>
      <Cuerpo vista={vista} />
      <div className="flex w-full flex-col gap-2 lg:flex-row">
        {sePuedeReintentar && (
          <BrandButton className={BOTON} onClick={onReintentar}>
            Reintentar
          </BrandButton>
        )}
        <BrandButton variant="secondary" className={BOTON} onClick={onVolver}>
          Volver
        </BrandButton>
      </div>
    </div>
  );
}

// Consulta las compañías al entrar, una sola vez (D-2), y guarda la respuesta en la cotización en curso.
// «Reintentar» borra la respuesta y el efecto consulta de nuevo. «Volver» descarta vehículo y resultado y
// conserva al cliente (decisión de Yaco, 2026-12-09).
export function ResultadoCotizacion() {
  const { estado, enviar } = useCotizacion();
  const router = useRouter();
  const { cliente, vehiculo, resultado } = estado;
  // «Volver» quita el vehículo y navega: sin esta marca, la redirección de abajo (hay cliente pero no vehículo)
  // pisaría esa navegación y llevaría al formulario del vehículo.
  const saliendo = useRef(false);

  // Sin cliente (acceso directo o recarga) no hay a quién cotizar. Con cliente pero sin vehículo, falta cargarlo.
  useEffect(() => {
    if (saliendo.current) return;
    if (!cliente) router.replace("/cotizar/asegurado");
    else if (!vehiculo) router.replace("/cotizar/vehiculo");
  }, [cliente, vehiculo, router]);

  useEffect(() => {
    if (!vehiculo || resultado) return;
    void consultarCotizacion(vehiculo, cotizadorVehiculo).then((respuesta) => {
      if (respuesta) enviar({ tipo: "guardarResultado", para: vehiculo, resultado: respuesta, en: Date.now() });
    });
  }, [vehiculo, resultado, enviar]);

  if (!cliente || !vehiculo) return null;

  return (
    <VistaResultadoCotizacion
      cliente={cliente.nombre}
      vehiculo={vehiculo}
      vista={vistaDeResultado(resultado ?? null)}
      onReintentar={() => enviar({ tipo: "quitarResultado" })}
      onVolver={() => {
        saliendo.current = true;
        enviar({ tipo: "quitarVehiculo" });
        router.push("/cotizar/asegurado");
      }}
    />
  );
}
