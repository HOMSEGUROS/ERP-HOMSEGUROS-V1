import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/cotizar/propuesta",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import type { PlanCotizado, ResultadoHub } from "../../lib/cotizar/hub";
import type { EstadoCotizacion } from "../../lib/cotizar/estado";
import type { VehiculoCotizacion } from "../../lib/cotizar/vehiculo";
import { CotizacionProvider } from "./cotizacion-provider";
import { PropuestaProvisoria } from "./propuesta-provisoria";

const CLIENTE = { id: "c1", nombre: "Andrés Molina", tipoDocumento: "DNI", numeroDocumento: "30123456" };
const VEHICULO: VehiculoCotizacion = {
  patente: "AB123CD",
  marca: "Chevrolet",
  modelo: "Onix 1.2 LT",
  anio: 2021,
  codigoPostal: "7000",
  localidad: "Tandil",
  uso: "particular",
  gnc: false,
  ceroKm: false,
  sumaAsegurada: 18400000,
};

const plan = (cambio: Partial<PlanCotizado> = {}): PlanCotizado => ({
  proveedorId: "prov_mercantil_andina",
  prima: 48900,
  moneda: "ARS",
  cobertura: "Terceros completo",
  vigenciaDesde: "2026-12-10",
  vigenciaHasta: "2027-01-10T00:00:00.000Z",
  estimado: false,
  ...cambio,
});

// El más caro llega primero: la destacada es el segundo de la respuesta (posición 1).
const RESULTADO: ResultadoHub = {
  tipo: "ok",
  planes: [plan(), plan({ cobertura: "Responsabilidad civil", prima: 21480 }), plan({ cobertura: "Todo riesgo", prima: 90000 })],
};

const html = (cambio: Partial<EstadoCotizacion>) =>
  renderToStaticMarkup(
    <CotizacionProvider inicial={{ ramo: "automotor", cliente: CLIENTE, vehiculo: VEHICULO, resultado: RESULTADO, consultadaEn: 0, ...cambio }}>
      <PropuestaProvisoria />
    </CotizacionProvider>,
  );

const VOLVER = /<a[^>]*href="\/cotizar\/resultado"[^>]*>Volver<\/a>/;

describe("propuesta provisoria con dos planes elegidos (CA-8)", () => {
  const h = html({ seleccion: ["prov_mercantil_andina:0", "prov_mercantil_andina:1"] });

  it("muestra el título, la compañía, la cobertura y el precio mensual de cada plan elegido", () => {
    expect(h).toContain("Cotizaciones elegidas");
    expect(h.match(/Mercantil Andina/g)).toHaveLength(2);
    expect(h).toContain("Terceros completo");
    expect(h).toContain("$ 48.900 / mes");
    expect(h).toContain("Responsabilidad civil");
    expect(h).toContain("$ 21.480 / mes");
  });

  it("no muestra los planes que no se eligieron", () => {
    expect(h).not.toContain("Todo riesgo");
    expect(h).not.toContain("$ 90.000");
  });

  it("el más barato es la «Opción destacada», va primero, y el otro es «Alternativa»", () => {
    expect(h.match(/Opción destacada/g)).toHaveLength(1);
    expect(h.match(/Alternativa/g)).toHaveLength(1);
    expect(h.indexOf("Opción destacada")).toBeLessThan(h.indexOf("Responsabilidad civil"));
    expect(h.indexOf("Responsabilidad civil")).toBeLessThan(h.indexOf("Alternativa"));
    expect(h.indexOf("Alternativa")).toBeLessThan(h.indexOf("Terceros completo"));
  });

  it("avisa que armar la propuesta viene después y ofrece «Volver» a la comparación (CA-10)", () => {
    expect(h).toContain("Armar la propuesta viene en el próximo paso, que todavía no está disponible.");
    expect(h).toMatch(VOLVER);
  });
});

describe("propuesta provisoria con un plan elegido", () => {
  const h = html({ seleccion: ["prov_mercantil_andina:2"] });

  it("ese plan es la «Opción destacada» y no hay alternativas", () => {
    expect(h).toContain("Todo riesgo");
    expect(h).toContain("$ 90.000 / mes");
    expect(h).toContain("Opción destacada");
    expect(h).not.toContain("Alternativa");
    expect(h).toMatch(VOLVER);
  });
});

describe("propuesta provisoria sin selección", () => {
  it("sin planes marcados no muestra nada (vuelve a /cotizar/resultado)", () => {
    expect(html({})).toBe("");
    expect(html({ seleccion: [] })).toBe("");
  });

  it("sin resultado no muestra nada aunque haya claves marcadas", () => {
    expect(html({ resultado: undefined, consultadaEn: undefined, seleccion: ["prov_mercantil_andina:0"] })).toBe("");
  });

  it("una clave que no es de un plan «Listo» del resultado no cuenta como selección", () => {
    expect(html({ seleccion: ["prov_mercantil_andina:7"] })).toBe("");
  });
});
