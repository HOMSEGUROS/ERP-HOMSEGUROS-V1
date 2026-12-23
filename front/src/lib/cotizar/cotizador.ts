import type { ResultadoHub } from "./hub";
import type { VehiculoCotizacion } from "./vehiculo";

// Lo que la pantalla del resultado usa para consultar las compañías (ERP-330). Recibe el vehículo y no la
// solicitud al hub: la solicitud, el token del PAS y la URL del hub se arman en el servidor.
// Es el punto de reemplazo cuando ERP-104 (comparar primas) defina su propio flujo.
export interface CotizadorVehiculo {
  // No lanza: cualquier falla vuelve como una variante de `ResultadoHub`.
  cotizar(vehiculo: VehiculoCotizacion, dniConductor?: string): Promise<ResultadoHub>;
}
