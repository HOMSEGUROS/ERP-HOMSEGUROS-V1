import type { SolicitudHub, VehiculoSolicitudHub } from "./hub";
import type { VehiculoCotizacion } from "./vehiculo";

// Arma lo que se le manda al hub desde el vehículo ya validado por el formulario (ERP-330, ERP-333).
// Función pura. Elige las claves una por una a propósito: el hub rechaza con 400 las
// propiedades que no conoce (como `nombre`), así que un campo nuevo del vehículo no puede colarse solo.
export function armarSolicitudHub(vehiculo: VehiculoCotizacion, dni?: string): SolicitudHub {
  const datosVehiculo: VehiculoSolicitudHub =
    vehiculo.infoauto !== undefined
      ? { infoauto: vehiculo.infoauto, anio: vehiculo.anio, patente: vehiculo.patente }
      : {
          marca: vehiculo.marca ?? "",
          modelo: vehiculo.modelo ?? "",
          anio: vehiculo.anio,
          patente: vehiculo.patente,
        };

  return {
    ramo: "automotor",
    ...(dni ? { conductor: { dni } } : {}),
    vehiculo: datosVehiculo,
    codigoPostal: vehiculo.codigoPostal,
    localidad: vehiculo.localidad,
    uso: vehiculo.uso,
    gnc: vehiculo.gnc,
    ceroKm: vehiculo.ceroKm,
    ...(vehiculo.sumaAsegurada !== undefined ? { sumaAsegurada: vehiculo.sumaAsegurada } : {}),
  };
}
