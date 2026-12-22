import type { APIRequestContext } from "@playwright/test";

export const FALSO = "http://127.0.0.1:54399/falso";

export async function prepararHub(request: APIRequestContext, dniEsperado: string | null, status = 200) {
  const plan = {
    moneda: "ARS", cobertura: "Terceros completo", vigenciaDesde: "2026-12-22", vigenciaHasta: "2027-01-22", estimado: false,
  };
  const planes = [
    { ...plan, proveedorId: "prov_mercantil_andina", prima: 48900 },
    {
      ...plan, proveedorId: "prov_sancor_seguros", prima: dniEsperado ? 45300 : 0,
      ...(!dniEsperado && { estimado: true, error: "falta el documento del conductor" }),
    },
  ];
  await request.put(FALSO, { data: { dniEsperado, status, planes, demoraMs: 700 } });
}
