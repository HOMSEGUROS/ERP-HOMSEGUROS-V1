import type { CotizadorVehiculo } from "./cotizador";
import { cotizarVehiculoAccion } from "./cotizador.acciones";
import type { ResultadoHub } from "./hub";
import type { VehiculoCotizacion } from "./vehiculo";

// CotizadorVehiculo para componentes de cliente: llama a una Server Action, así que el hub, el token y la
// URL quedan en el servidor. No importa el SDK de Supabase.
export class CotizadorVehiculoRemoto implements CotizadorVehiculo {
  async cotizar(vehiculo: VehiculoCotizacion, dniConductor?: string): Promise<ResultadoHub> {
    try {
      return await cotizarVehiculoAccion(vehiculo, dniConductor);
    } catch {
      // La acción no llegó o falló (red caída, front de una versión vieja): la interfaz no lanza.
      return { tipo: "sin_conexion" };
    }
  }
}
