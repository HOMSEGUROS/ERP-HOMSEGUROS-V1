import type { ClienteCotizacion, EstadoCotizacion } from "./estado";
import { planesMarcados, type RespuestaGenerar } from "./propuesta";

interface Cotizacion {
  // Fijo desde el primer intento. Si la respuesta se pierde después de guardar, el reintento reemplaza esa propuesta
  // en vez de dejar dos vigentes (RN-8).
  id: string;
  enCurso?: { pedido: string; respuesta: Promise<RespuestaGenerar> };
}

// Por cotización. El cliente la identifica: elegir otro empieza una nueva (ERP-95, SUP-6).
// Vive en el módulo y no en un componente: sobrevive a un doble montaje.
const cotizaciones = new WeakMap<ClienteCotizacion, Cotizacion>();

// UUID v4. `crypto.randomUUID` falta en una página sin HTTPS que no es localhost, como un celular contra la máquina
// de desarrollo. `getRandomValues` está siempre.
function idNuevo(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

function cotizacionDe(cliente: ClienteCotizacion): Cotizacion {
  const conocida = cotizaciones.get(cliente);
  if (conocida) return conocida;
  const nueva: Cotizacion = { id: idNuevo() };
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
  const { cliente, vehiculo, consultadaEn, comentario, propuesta, dniConductor } = estado;
  if (!cliente) return Promise.resolve({ tipo: "error" });
  const cotizacion = cotizacionDe(cliente);
  const datos = {
    cliente,
    vehiculo,
    planes: planesMarcados(estado),
    consultadaEn,
    comentario,
    ...(dniConductor ? { dniConductor } : {}),
  };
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
