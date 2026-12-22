import type { ClienteCotizacion, EstadoCotizacion } from "./estado";
import { planesMarcados, type RespuestaGenerar } from "./propuesta";

interface Cotizacion {
  // Fijo desde el primer intento. Si la respuesta se pierde después de guardar, el reintento reemplaza esa propuesta
  // en vez de dejar dos vigentes (RN-8).
  id: string | undefined;
  enCurso?: { pedido: string; respuesta: Promise<RespuestaGenerar> };
}

// Por cotización. El cliente la identifica: elegir otro empieza una nueva (ERP-95, SUP-6).
// Vive en el módulo y no en un componente: sobrevive a un doble montaje.
const cotizaciones = new WeakMap<ClienteCotizacion, Cotizacion>();

function cotizacionDe(cliente: ClienteCotizacion): Cotizacion {
  const conocida = cotizaciones.get(cliente);
  if (conocida) return conocida;
  // `randomUUID` falta en una página sin HTTPS que no es localhost: ahí el id lo pone el servidor.
  const nueva: Cotizacion = { id: (crypto as Partial<Crypto>).randomUUID?.() };
  cotizaciones.set(cliente, nueva);
  return nueva;
}

// Genera la propuesta una sola vez a la vez (RN-15). Cada llamada consulta a la compañía y guarda un PDF, así que un
// segundo toque igual recibe la respuesta del primero. Si el PAS cambió algo en el medio, es otro pedido: espera a que
// termine el anterior, para que la última propuesta guardada sea la última pedida.
// No rechaza: una acción que no llegó es un error más.
export function generarPropuesta(
  estado: EstadoCotizacion,
  accion: (entrada: unknown) => Promise<RespuestaGenerar>,
): Promise<RespuestaGenerar> {
  const { cliente, vehiculo, consultadaEn, comentario, propuesta } = estado;
  if (!cliente) return Promise.resolve({ tipo: "error" });
  const cotizacion = cotizacionDe(cliente);
  const datos = { cliente, vehiculo, planes: planesMarcados(estado), consultadaEn, comentario };
  const pedido = JSON.stringify(datos);
  const anterior = cotizacion.enCurso;
  if (anterior?.pedido === pedido) return anterior.respuesta;

  const llamar = () => accion({ cotizacionId: propuesta?.cotizacionId ?? cotizacion.id, ...datos });
  const respuesta = (anterior ? anterior.respuesta.then(llamar) : llamar())
    .catch((): RespuestaGenerar => ({ tipo: "error" }))
    .finally(() => {
      if (cotizacion.enCurso?.respuesta === respuesta) cotizacion.enCurso = undefined;
    });
  cotizacion.enCurso = { pedido, respuesta };
  return respuesta;
}
