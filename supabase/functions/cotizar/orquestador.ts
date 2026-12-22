// Orquestador de fan-out — paso 05
// Llama a cada IProveedorACL en paralelo con Promise.allSettled + AbortController (4 s por defecto, plazo configurable).
// Nunca Promise.all: un proveedor caído no cancela las demás.
// Si un ACL ignora AbortSignal, se compite contra el aborto global (CA-17).

import {
  SolicitudCotizacion,
  CotizacionCanonica,
  IProveedorACL,
} from "../_shared/types.ts";

export const TIEMPO_ESPERA_GLOBAL_MS = 4000;

export function resultadoRechazado(proveedorId: string, motivo: string): CotizacionCanonica {
  return {
    proveedorId,
    prima: 0,
    moneda: "ARS",
    cobertura: "",
    vigenciaDesde: "",
    vigenciaHasta: "",
    error: motivo,
    estimado: true,
  };
}

function esAborto(reason: unknown): boolean {
  return reason instanceof Error && reason.name === "AbortError";
}

function mensajeRechazo(reason: unknown): string {
  if (esAborto(reason)) return "sin respuesta del proveedor";
  return "proveedor no disponible";
}

function hastaAbortar<T>(promesa: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    promesa.then(
      (valor) => {
        signal.removeEventListener("abort", onAbort);
        resolve(valor);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

export class Orquestador {
  proveedores: IProveedorACL[];
  tiempoEsperaMs: number;

  constructor(proveedores: IProveedorACL[], tiempoEsperaMs = TIEMPO_ESPERA_GLOBAL_MS) {
    this.proveedores = proveedores;
    this.tiempoEsperaMs = tiempoEsperaMs;
  }

  async cotizarEnParalelo(
    solicitud: SolicitudCotizacion
  ): Promise<CotizacionCanonica[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.tiempoEsperaMs);

    try {
      const resultados = await Promise.allSettled(
        this.proveedores.map((proveedor) =>
          hastaAbortar(
            proveedor.cotizar(solicitud, controller.signal),
            controller.signal
          )
        )
      );

      const planes: CotizacionCanonica[] = [];

      for (let i = 0; i < resultados.length; i++) {
        const resultado = resultados[i];
        const proveedorId = this.proveedores[i]?.proveedorId ?? "desconocido";
        if (resultado.status === "fulfilled") {
          planes.push(...resultado.value);
        } else {
          planes.push(resultadoRechazado(proveedorId, mensajeRechazo(resultado.reason)));
        }
      }

      return planes;
    } finally {
      clearTimeout(timer);
    }
  }
}
