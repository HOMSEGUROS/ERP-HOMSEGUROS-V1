import type { PlanCotizado } from "./hub";

// El hub devuelve una tarjeta por canal, incluso cuando no hay convenio.
export const COMPANIAS_CONSULTADAS = ["prov_mercantil_andina", "prov_sancor_seguros"] as const;

const NOMBRES_COMPANIA: Record<string, string> = {
  prov_mercantil_andina: "Mercantil Andina",
  prov_sancor_seguros: "Sancor Seguros",
};

export function nombreCompania(proveedorId: string): string {
  return NOMBRES_COMPANIA[proveedorId] ?? proveedorId;
}

// Redondea a 2 decimales como `round(numeric, 2)` de Postgres, que sube la mitad (1.005 pasa a 1.01).
// `Math.round(x * 100) / 100` no sirve: 1.005 * 100 da 100.49999999999999 y quedaría en 1.00. Con
// `toPrecision(15)` se descarta ese error de coma flotante antes de redondear. Las primas son positivas.
export function redondearPrima(prima: number): number {
  return Math.round(Number((prima * 100).toPrecision(15))) / 100;
}

function conPuntos(entero: string): string {
  return entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

// "$ 21.480", o con centavos si los tiene: "$ 21.480,50". Sin `Intl` para no depender de los datos de idioma
// de cada entorno (igual que `formatearSumaAsegurada`).
// Redondea con `redondearPrima`: el precio que ve el PAS al comparar es el mismo que se guarda y va al PDF.
export function formatearPrima(prima: number, moneda: PlanCotizado["moneda"]): string {
  const [entero, centavos] = redondearPrima(prima).toFixed(2).split(".");
  const simbolo = moneda === "USD" ? "US$" : "$";
  return `${simbolo} ${conPuntos(entero)}${centavos === "00" ? "" : `,${centavos}`}`;
}
