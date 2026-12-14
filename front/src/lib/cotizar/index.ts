import type { CatalogoVehiculos } from "./catalogo";
import { CatalogoVehiculosRemoto } from "./catalogo.remoto";
import type { ClientesRepo } from "./clientes";
import { ClientesRepoRemoto } from "./clientes.remoto";
import type { CotizadorVehiculo } from "./cotizador";
import { CotizadorVehiculoRemoto } from "./cotizador.remoto";
import type { DecodificadorPatente } from "./decodificador";
import { DecodificadorPatenteEjemplo } from "./decodificador.ejemplo";

// Punto único de entrada para las pantallas (que corren en el navegador): la
// consulta real sale por Server Actions hacia ClientesRepoSupabase. La
// implementación de ejemplo (clientes.ejemplo.ts) queda para las pruebas.
export const clientesRepo: ClientesRepo = new ClientesRepoRemoto();

// Hoy decodifica con un vehículo fijo (SUP-1). El servicio real se enchufa acá.
export const decodificador: DecodificadorPatente = new DecodificadorPatenteEjemplo();

// Consulta al hub de cotizaciones por el vehículo (ERP-330). Sale por una Server Action: el token del PAS
// y la URL del hub no pasan por el navegador. Lo usa la pantalla «Comparar primas» (ERP-104).
export const cotizadorVehiculo: CotizadorVehiculo = new CotizadorVehiculoRemoto();

// Catálogo de vehículos (ERP-333). Sale por Server Actions hacia la Edge Function `vehiculos`.
export const catalogoVehiculos: CatalogoVehiculos = new CatalogoVehiculosRemoto();
