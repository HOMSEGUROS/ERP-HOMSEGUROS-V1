// Estado de la cotización en curso (spec ERP-87/89, 4 y SUP-3): vive solo en
// la memoria del navegador, nunca se escribe en base ni en almacenamiento
// persistente. Recargar la pantalla lo pierde (CU-12, guardar y retomar, está
// diferido). Este módulo es puro: el componente que lo guarda en React está
// en `components/cotizar/cotizacion-provider.tsx`.

import { planesElegidos } from "./comparacion";
import type { ResultadoHub } from "./hub";
import type { PropuestaGenerada } from "./propuesta";
import type { VehiculoCotizacion } from "./vehiculo";

// Hoy solo Automotor está habilitado (SUP-2); se amplía cuando se habiliten más ramos.
export type RamoCotizacion = "automotor";

// Un cliente existente trae su `id`; uno nuevo todavía no existe en base
// (se persiste recién en CU-14). A un cliente existente le pueden faltar el
// email o el teléfono y se cotiza igual (RN-10).
export interface ClienteCotizacion {
  id?: string;
  nombre: string;
  tipoDocumento: string;
  numeroDocumento: string;
  email?: string;
  telefono?: string;
}

export interface EstadoCotizacion {
  ramo: RamoCotizacion | null;
  cliente: ClienteCotizacion | null;
  // El riesgo depende del cliente: cambiar de cliente o de ramo lo borra (ERP-101).
  vehiculo: VehiculoCotizacion | null;
  // Solo en memoria y fuera del vehículo que viaja a la propuesta.
  dniConductor?: string;
  // Lo que respondió el hub al consultar este vehículo (ERP-330, D-6). Ausente mientras no hay respuesta.
  // Depende del vehículo: cambiar de ramo, cliente o vehículo lo borra.
  resultado?: ResultadoHub;
  // Claves de los planes marcados (ERP-104, SUP-12). Ausente = ninguno. Se borra con cada resultado nuevo.
  seleccion?: string[];
  // Cuándo se guardó el resultado, en ms desde epoch (ERP-104, 4.3). Solo existe junto con `resultado`.
  consultadaEn?: number;
  // Lo que escribió el PAS para el PDF, sin recortar (ERP-95, SUP-7). Ausente = vacío. Es de la cotización:
  // cambiar el vehículo o los planes lo conserva, cambiar de ramo o de cliente lo borra.
  comentario?: string;
  // La última propuesta generada en esta cotización (ERP-95). Se borra junto con el comentario.
  propuesta?: PropuestaGenerada;
}

export type AccionCotizacion =
  | { tipo: "elegirRamo"; ramo: RamoCotizacion }
  | { tipo: "elegirCliente"; cliente: ClienteCotizacion }
  | { tipo: "quitarCliente" }
  | { tipo: "cargarVehiculo"; vehiculo: VehiculoCotizacion; dniConductor?: string }
  | { tipo: "quitarVehiculo" }
  // `para` es el vehículo que se consultó: si mientras tanto cambió o se quitó, la respuesta llega tarde y se ignora.
  // `en` es la hora de la respuesta: la pasa el componente para que el reductor siga puro.
  // `seleccion` deja marcados los mismos planes cuando se vuelve a consultar antes de generar el PDF (ERP-95, RN-7).
  | { tipo: "guardarResultado"; para: VehiculoCotizacion; resultado: ResultadoHub; en: number; seleccion?: string[] }
  | { tipo: "quitarResultado" }
  | { tipo: "alternarPlan"; clave: string }
  | { tipo: "escribirComentario"; texto: string }
  // `para` es el cliente con el que se generó: si mientras tanto se eligió otro, es otra cotización y se ignora.
  | { tipo: "propuestaGenerada"; para: ClienteCotizacion; dniConductor?: string; propuesta: PropuestaGenerada }
  | { tipo: "descartar" };

export const estadoInicial: EstadoCotizacion = { ramo: null, cliente: null, vehiculo: null };

// El estado sin la respuesta del hub, ni la selección, ni su hora: todo cambio de ramo, cliente o vehículo los invalida (RN-10).
// Conserva el comentario y la propuesta: cambiar el riesgo sigue en la misma cotización (ERP-95, SUP-6).
function sinResultado({ ramo, cliente, vehiculo, dniConductor, comentario, propuesta }: EstadoCotizacion): EstadoCotizacion {
  return {
    ramo,
    cliente,
    vehiculo,
    ...(dniConductor ? { dniConductor } : {}),
    ...(comentario === undefined ? {} : { comentario }),
    ...(propuesta === undefined ? {} : { propuesta }),
  };
}

// Cambiar de cliente empieza otra cotización: no arrastra el comentario ni la propuesta (ERP-95, SUP-6, SUP-7).
function sinCotizacion({ ramo, cliente, vehiculo }: EstadoCotizacion): EstadoCotizacion {
  return { ramo, cliente, vehiculo };
}

export function reducirCotizacion(estado: EstadoCotizacion, accion: AccionCotizacion): EstadoCotizacion {
  switch (accion.tipo) {
    // Cada cotización es de un solo ramo: elegir uno empieza de cero (RN-3, RN-5).
    case "elegirRamo":
      return { ramo: accion.ramo, cliente: null, vehiculo: null };
    case "elegirCliente":
      return { ...sinCotizacion(estado), cliente: accion.cliente, vehiculo: null };
    // "Elegir otro cliente": el ramo sigue.
    case "quitarCliente":
      return { ...sinCotizacion(estado), cliente: null, vehiculo: null };
    // `cargarVehiculo` recibe un vehículo ya validado por el formulario.
    case "cargarVehiculo": {
      const siguiente = sinResultado(estado);
      if (estado.dniConductor !== accion.dniConductor) {
        delete siguiente.propuesta;
        // Una nueva referencia invalida también respuestas tardías del mismo auto.
        siguiente.vehiculo = { ...accion.vehiculo };
      } else {
        siguiente.vehiculo = accion.vehiculo;
      }
      if (accion.dniConductor) siguiente.dniConductor = accion.dniConductor;
      else delete siguiente.dniConductor;
      return siguiente;
    }
    case "quitarVehiculo": {
      const siguiente = sinResultado(estado);
      if (siguiente.dniConductor) delete siguiente.propuesta;
      delete siguiente.dniConductor;
      return { ...siguiente, vehiculo: null };
    }
    case "guardarResultado":
      if (estado.vehiculo !== accion.para) return estado;
      return {
        ...sinResultado(estado),
        resultado: accion.resultado,
        consultadaEn: accion.en,
        ...(accion.seleccion === undefined ? {} : { seleccion: accion.seleccion }),
      };
    case "quitarResultado":
      return sinResultado(estado);
    // Solo se marca un plan «Listo» del resultado actual (RN-5, RN-14). Cualquier otra clave se ignora.
    case "alternarPlan": {
      if (planesElegidos(estado.resultado, [accion.clave]).length === 0) return estado;
      const seleccion = estado.seleccion ?? [];
      return {
        ...estado,
        seleccion: seleccion.includes(accion.clave) ? seleccion.filter((c) => c !== accion.clave) : [...seleccion, accion.clave],
      };
    }
    case "escribirComentario":
      return { ...estado, comentario: accion.texto };
    case "propuestaGenerada":
      return estado.cliente === accion.para && estado.dniConductor === accion.dniConductor
        ? { ...estado, propuesta: accion.propuesta }
        : estado;
    case "descartar":
      return estadoInicial;
  }
}

// Entrar a una pantalla del flujo (`/cotizar/...`) sin ramo elegido, o
// recargar a mitad del flujo, lleva a "Elegí la cobertura" (CA-19).
export function rutaDeRedireccion(pathname: string, ramo: RamoCotizacion | null): string | null {
  if (ramo) return null;
  const dentroDelFlujo = pathname.startsWith("/cotizar/") && pathname !== "/cotizar/";
  return dentroDelFlujo ? "/cotizar" : null;
}
