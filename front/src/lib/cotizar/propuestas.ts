import type { PropuestaGenerada, ResumenPropuesta } from "./propuesta";

export interface DatosPropuesta {
  id: string;
  // Las propuestas con el mismo id de cotización se reemplazan (RN-8).
  cotizacionId: string;
  // El productor dueño de la propuesta. Sale de la sesión, nunca del navegador.
  productorId: string;
  resumen: ResumenPropuesta;
  generadaEn: Date;
}

export interface PropuestasRepo {
  // Guarda el PDF y registra la propuesta. Si algo falla, lanza y no queda ninguna de las dos cosas.
  guardar(datos: DatosPropuesta, pdf: Uint8Array): Promise<PropuestaGenerada>;
  // Una URL temporal para abrir el PDF. null si la propuesta no existe o no es del PAS de la sesión.
  urlDelPdf(id: string): Promise<string | null>;
}
