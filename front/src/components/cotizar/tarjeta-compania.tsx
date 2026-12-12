import type { EstadoTarjeta, TarjetaCompania as DatosTarjeta } from "../../lib/cotizar/comparacion";
import { formatearPrima } from "../../lib/cotizar/resultado";
import { cn } from "../../lib/cn";
import { BrandButton } from "../ui/brand-button";
import { Checkbox } from "../ui/checkbox";
import { StatusBadge, type EstadoBadge } from "../ui/status-badge";

// Tarjeta de una compañía en «Comparar primas» (spec ERP-104, 4.2; Figma 212:3106, 212:3256, 212:2854).
// Vista pura: el estado, la selección y la destacada llegan armados desde `lib/cotizar/comparacion`.

// «Cargando» es de toda la pantalla (RN-4), así que no es un `EstadoTarjeta`: la tarjeta solo conoce el nombre.
export type TarjetaVisible = DatosTarjeta | { estado: "cargando"; nombre: string };

type EstadoVisible = EstadoTarjeta | "cargando";

// La línea bajo el nombre en los estados sin planes. `reintentar` vive acá y no en el estado: sin línea no hay dónde ponerlo.
interface PieDeTarjeta {
  texto: string;
  reintentar: boolean;
}

// Textos y colores fijados por el frame (SUP-9).
const ESTADOS: Record<EstadoVisible, { etiqueta: string; badge: EstadoBadge; pie?: PieDeTarjeta }> = {
  cargando: { etiqueta: "Cargando", badge: "info", pie: { texto: "Consultando a la compañía…", reintentar: false } },
  listo: { etiqueta: "Listo", badge: "success" },
  no_disponible: { etiqueta: "No disponible", badge: "danger", pie: { texto: "La compañía devolvió un error.", reintentar: true } },
  sin_respuesta: { etiqueta: "Sin respuesta", badge: "warning", pie: { texto: "No respondió a tiempo.", reintentar: true } },
  // No ofrece reintentar: el PAS lo corrige con «Volver» (CA-4).
  no_cotiza: { etiqueta: "No cotiza", badge: "neutral" },
};

const MOTIVO_NO_COTIZA = "El vehículo no se puede cotizar en esta compañía.";

interface VistaTarjetaCompaniaProps {
  tarjeta: TarjetaVisible;
  // Claves de los planes marcados (SUP-12) y la del más barato entre ellos (`destacada`).
  seleccion: readonly string[];
  destacada: string | null;
  onAlternarPlan: (clave: string) => void;
  // «Reintentar» consulta de nuevo a todas las compañías (PA-6); quien monta la tarjeta decide cómo.
  onReintentar: () => void;
}

export function VistaTarjetaCompania({ tarjeta, seleccion, destacada, onAlternarPlan, onReintentar }: VistaTarjetaCompaniaProps) {
  const { etiqueta, badge, pie } = ESTADOS[tarjeta.estado];
  const cargando = tarjeta.estado === "cargando";
  const planes = cargando ? [] : tarjeta.planes;
  const conMarcados = planes.some((p) => seleccion.includes(p.clave));
  const conDestacada = planes.some((p) => p.clave === destacada);

  return (
    <section
      // Los lectores de pantalla saben que la tarjeta todavía no tiene su contenido.
      aria-busy={cargando || undefined}
      className={cn(
        "flex w-full flex-col gap-2 rounded-xl border border-line bg-white px-3 py-2.5 lg:p-4",
        conMarcados && "border-2 border-primary",
        conDestacada && "bg-brand-subtle",
      )}
    >
      <header className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 text-[15px] font-semibold leading-[22px] text-title">{tarjeta.nombre}</h2>
        <StatusBadge estado={badge}>{etiqueta}</StatusBadge>
      </header>

      {tarjeta.estado === "listo" &&
        planes.map((plan) => {
          const marcado = seleccion.includes(plan.clave);
          return (
            <div key={plan.clave} className="flex items-start gap-2">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Checkbox label={plan.cobertura} checked={marcado} onChange={() => onAlternarPlan(plan.clave)} />
                {marcado && (
                  <p className="pl-6 text-[11px] font-medium uppercase leading-4 tracking-[0.6px] text-primary-deep">
                    {plan.clave === destacada ? "Opción destacada" : "Alternativa"}
                  </p>
                )}
              </div>
              <p className="shrink-0 whitespace-nowrap text-sm font-medium leading-5 text-title">{`${formatearPrima(plan.prima, plan.moneda)} / mes`}</p>
            </div>
          );
        })}

      {tarjeta.estado === "no_cotiza" && (
        <p className="text-[13px] leading-[18px] text-slate">{tarjeta.motivo || MOTIVO_NO_COTIZA}</p>
      )}

      {pie && (
        <div className="flex items-center gap-2 text-hint">
          <p className="min-w-0 flex-1 text-xs leading-4">{pie.texto}</p>
          {pie.reintentar ? (
            <BrandButton variant="secondary" className="h-7 w-auto shrink-0 px-3 text-xs leading-4" onClick={onReintentar}>
              Reintentar
            </BrandButton>
          ) : (
            <p aria-hidden="true" className="shrink-0 text-sm font-medium leading-5">
              —
            </p>
          )}
        </div>
      )}
    </section>
  );
}
