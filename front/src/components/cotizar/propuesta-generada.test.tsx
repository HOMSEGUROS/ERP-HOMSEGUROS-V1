import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/cotizar/propuesta/generada",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import type { PropuestaGenerada as Propuesta } from "../../lib/cotizar/propuesta";
import { CotizacionProvider } from "./cotizacion-provider";
import { PropuestaGenerada } from "./propuesta-generada";

const PROPUESTA: Propuesta = {
  id: "3f0c9a52-7a0e-4a35-9d5b-0a4b8f3e1c77",
  cotizacionId: "q1",
  generadaEn: "2026-12-18T02:40:00.000Z",
  nombreArchivo: "Propuesta María Fernández.pdf",
  cliente: "María Fernández",
  vehiculo: "Volkswagen Gol Trend 1.6 · 2019",
  cantidadOpciones: 3,
  companiaDestacada: "Sancor Seguros",
};
// Sin cliente, vehículo ni planes en el estado: todo lo que se ve sale de la propuesta.
const html = (propuesta?: Propuesta) =>
  renderToStaticMarkup(
    <CotizacionProvider inicial={{ ramo: "automotor", cliente: null, vehiculo: null, propuesta }}>
      <PropuestaGenerada />
    </CotizacionProvider>,
  );

describe("propuesta generada (B1, CA-8)", () => {
  const h = html(PROPUESTA);

  it("dice que quedó guardada y que no se envió (RN-5)", () => {
    expect(h).toContain(">Generada</span>");
    expect(h).toContain("Propuesta generada");
    expect(h).toContain("La propuesta para María Fernández quedó guardada. Todavía no se envió.");
  });

  it("muestra los datos de la propuesta, con la hora de Argentina", () => {
    expect(h).toContain("Volkswagen Gol Trend 1.6 · 2019");
    expect(h).toContain("3 opciones · destacada: Sancor Seguros");
    expect(h).toContain("17/12/2026, 23:40");
    expect(h).toContain("Propuesta María Fernández.pdf");
    expect(html({ ...PROPUESTA, cantidadOpciones: 1 })).toContain("1 opción · destacada: Sancor Seguros");
  });

  it("«Ver PDF» abre el archivo de esa propuesta en otra pestaña", () => {
    const enlace = h.match(/<a[^>]*>Ver PDF<\/a>/)?.[0];
    expect(enlace).toContain(`href="/propuestas/${PROPUESTA.id}/pdf"`);
    expect(enlace).toContain('target="_blank"');
    expect(enlace).toContain('rel="noopener"');
  });

  it("«Enviar a …» se ve deshabilitado y «Volver al inicio» lleva a Pendientes (PA-4)", () => {
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Enviar a María Fernández<\/button>/);
    expect(h).toMatch(/<a[^>]*href="\/pendientes"[^>]*>Volver al inicio<\/a>/);
  });
});

it("sin propuesta no muestra nada y vuelve al resumen", () => {
  expect(html()).toBe("");
});
