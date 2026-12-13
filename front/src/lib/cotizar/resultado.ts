import type { PlanCotizado } from "./hub";

// Las compañías a las que se consulta hoy. Solo Mercantil Andina está conectada (ERP-241).
export const COMPANIAS_CONSULTADAS = ["prov_mercantil_andina"] as const;

const NOMBRES_COMPANIA: Record<string, string> = {
  prov_mercantil_andina: "Mercantil Andina",
};

export function nombreCompania(proveedorId: string): string {
  return NOMBRES_COMPANIA[proveedorId] ?? proveedorId;
}

function conPuntos(entero: string): string {
  return entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

// "$ 21.480", o con centavos si los tiene: "$ 21.480,50". Sin `Intl` para no depender de los datos de idioma
// de cada entorno (igual que `formatearSumaAsegurada`).
export function formatearPrima(prima: number, moneda: PlanCotizado["moneda"]): string {
  const [entero, centavos] = prima.toFixed(2).split(".");
  const simbolo = moneda === "USD" ? "US$" : "$";
  return `${simbolo} ${conPuntos(entero)}${centavos === "00" ? "" : `,${centavos}`}`;
}
