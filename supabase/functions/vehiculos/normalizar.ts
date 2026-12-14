// Normalización del texto de búsqueda de vehículos — ERP-333 (T-3, spec 4.4).
// Mercantil rechaza con 400 los textos de más de 30 caracteres y no encuentra los que
// llevan tildes o guiones («Citroën C3» da 0 resultados, «Citroen C3» da 7). Medido en apidev.
// El front aplica la misma regla para no mandar de más; la función es la autoridad.

export const MAX_TEXTO = 30;
export const MIN_CARACTERES = 2;

// Quita tildes y diéresis, pasa guiones y puntos a espacio, colapsa espacios y recorta bordes.
// No corta ni cambia mayúsculas (Mercantil no las distingue). La Ñ pasa a N (SUP-1, sin medir).
export function normalizarTexto(crudo: string): string {
  return crudo
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[-.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Lo que arma el front: normaliza y corta en 30 sin dejar un espacio al final.
export function prepararBusqueda(crudo: string): string {
  return normalizarTexto(crudo).slice(0, MAX_TEXTO).trimEnd();
}

// Menos de 2 letras o números no se consulta (CA-4). Cuenta números para no perder «208» ni «A3».
export function textoConsultable(texto: string): boolean {
  return (texto.match(/[\p{L}\p{N}]/gu) ?? []).length >= MIN_CARACTERES;
}

// Año de ERP-101: 4 números entre 1980 y el año siguiente al actual.
export function anioValido(anio: number, hoy: Date): boolean {
  return Number.isInteger(anio) && anio >= 1980 && anio <= hoy.getFullYear() + 1;
}
