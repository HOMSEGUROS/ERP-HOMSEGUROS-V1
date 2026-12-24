import type { CotizadorVehiculo } from "./cotizador";
import type { ResultadoHub } from "./hub";
import type { VehiculoCotizacion } from "./vehiculo";

// Vehículos que tienen una consulta en curso. Vive en el módulo y no en un componente: sobrevive a un
// doble montaje (StrictMode, volver a la pantalla) que crea otra instancia del componente.
const enCurso = new WeakSet<VehiculoCotizacion>();

// Consulta las compañías por el vehículo, una sola vez a la vez (ERP-330, D-2). Cada consulta registra una
// cotización real en Mercantil, así que un doble montaje o un doble toque no puede repetirla.
// Devuelve null si ya hay una consulta en curso para ese vehículo: quien la inició recibe la respuesta.
// Al terminar libera el vehículo, así «Reintentar» consulta de nuevo.
export async function consultarCotizacion(
  vehiculo: VehiculoCotizacion,
  cotizador: CotizadorVehiculo,
  dniConductor?: string,
): Promise<ResultadoHub | null> {
  if (enCurso.has(vehiculo)) return null;
  enCurso.add(vehiculo);
  try {
    return await (dniConductor ? cotizador.cotizar(vehiculo, dniConductor) : cotizador.cotizar(vehiculo));
  } finally {
    enCurso.delete(vehiculo);
  }
}
