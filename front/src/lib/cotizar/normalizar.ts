export const MAX_TEXTO = 30;
export const MIN_CARACTERES = 2;

// Espeja `supabase/functions/vehiculos/normalizar.ts`: el front no importa código de las
// Edge Functions y aplica la misma regla para no mandar textos que Mercantil rechaza o ignora.
export function normalizarTexto(crudo: string): string {
  return crudo
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[-.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function prepararBusqueda(crudo: string): string {
  return normalizarTexto(crudo).slice(0, MAX_TEXTO).trimEnd();
}

export function textoConsultable(texto: string): boolean {
  return (texto.match(/[\p{L}\p{N}]/gu) ?? []).length >= MIN_CARACTERES;
}

export function anioValido(anio: number, hoy: Date): boolean {
  return Number.isInteger(anio) && anio >= 1980 && anio <= hoy.getFullYear() + 1;
}
