import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/cotizar/propuesta",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import type { EstadoCotizacion } from "../../lib/cotizar/estado";
import type { PlanCotizado, ResultadoHub } from "../../lib/cotizar/hub";
import type { VehiculoCotizacion } from "../../lib/cotizar/vehiculo";
import { CotizacionProvider } from "./cotizacion-provider";
import { ResumenPropuesta } from "./resumen-propuesta";

const CLIENTE = { id: "c1", nombre: "María Fernández", tipoDocumento: "DNI", numeroDocumento: "30123456" };
const VEHICULO: VehiculoCotizacion = {
  patente: "AB123CD",
  nombre: "Volkswagen Gol Trend 1.6",
  anio: 2019,
  codigoPostal: "1414",
  localidad: "CABA",
  uso: "particular",
  gnc: false,
  ceroKm: false,
  sumaAsegurada: 7524000,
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
  planes: [
    plan(),
    plan({ proveedorId: "prov_sancor_seguros", cobertura: "Responsabilidad civil", prima: 45300 }),
    plan({ cobertura: "Todo riesgo", prima: 90000 }),
  ],
};
const DOS = ["prov_mercantil_andina:0", "prov_sancor_seguros:1"];

const html = (cambio: Partial<EstadoCotizacion> = {}) =>
  renderToStaticMarkup(
    <CotizacionProvider
      inicial={{
        ramo: "automotor",
        cliente: CLIENTE,
        vehiculo: VEHICULO,
        resultado: RESULTADO,
        seleccion: DOS,
        consultadaEn: Date.UTC(2026, 11, 17, 17, 32),
        ...cambio,
      }}
    >
      <ResumenPropuesta nombrePas="Juan Pérez" />
    </CotizacionProvider>,
  );

const BOTON = /<button[^>]*>Generar PDF<\/button>/;

describe("resumen de propuesta, comentario vacío (A1, CA-1)", () => {
  const h = html();

  it("muestra el cliente y el vehículo, cada uno con su «Corregir datos»", () => {
    expect(h).toContain("Resumen de propuesta");
    expect(h).toContain("María Fernández");
    expect(h).toContain("DNI 30.123.456 · Asegurado y tomador");
    expect(h).toContain("Volkswagen Gol Trend 1.6 · 2019");
    expect(h).toContain("Uso particular · CP 1414, CABA");
    expect(h).toMatch(/<a[^>]*aria-label="Corregir datos del cliente"[^>]*href="\/cotizar\/asegurado"/);
    expect(h).toMatch(/<a[^>]*aria-label="Corregir datos del vehículo"[^>]*href="\/cotizar\/vehiculo"/);
  });

  it("«‹ Volver a elegir» lleva a la comparación (CA-3)", () => {
    expect(h).toMatch(/<a[^>]*href="\/cotizar\/resultado"[^>]*>‹ Volver a elegir<\/a>/);
  });

  it("cada opción elegida lleva compañía, cobertura, suma estimada, hora y precio por mes (CA-22)", () => {
    expect(h).toContain("Mercantil Andina");
    expect(h).toContain("Sancor Seguros");
    expect(h).toContain("$ 48.900 / mes");
    expect(h).toContain("$ 45.300 / mes");
    expect(h.match(/Suma estimada: \$ 7\.524\.000/g)).toHaveLength(2);
    expect(h.match(/Cotizada a las 14:32/g)).toHaveLength(2);
    expect(h).toContain("Precio por mes: prima comercial + recargos + impuestos.");
  });

  it("la más barata es la «Opción destacada» y va primero (RN-9)", () => {
    expect(h.match(/Opción destacada/g)).toHaveLength(1);
    expect(h.match(/>Alternativa</g)).toHaveLength(1);
    expect(h.indexOf("Opción destacada")).toBeLessThan(h.indexOf("Sancor Seguros"));
    expect(h.indexOf("Sancor Seguros")).toBeLessThan(h.indexOf(">Alternativa<"));
    expect(h.indexOf(">Alternativa<")).toBeLessThan(h.indexOf("Mercantil Andina"));
  });

  it("no muestra los planes que no se eligieron", () => {
    expect(h).not.toContain("Todo riesgo");
    expect(h).not.toContain("$ 90.000");
  });

  it("la vista previa lleva el logo de HOM y el nombre del PAS (RN-17)", () => {
    const previa = h.slice(h.indexOf("Vista previa del PDF"));
    expect(previa).toContain("hom-logo.png");
    expect(previa).toContain("Propuesta de seguro automotor");
    expect(previa).toMatch(/\d{2}\/\d{2}\/\d{4} · PAS Juan Pérez/);
  });

  it("el comentario arranca vacío con el contador en 0/500", () => {
    expect(h).toContain("Comentario para el cliente (opcional)");
    expect(h).toContain("Aparece en el PDF, debajo de las opciones.");
    expect(h).toContain("0/500");
    expect(h).not.toContain("aria-invalid");
  });

  it("«Generar PDF» se ve deshabilitado hasta la rebanada B", () => {
    expect(h.match(BOTON)?.[0]).toContain("disabled");
  });

  it("no muestra comisión, descuento ni un límite de vigencia (RN-6, RN-7)", () => {
    expect(h).not.toMatch(/comisi[oó]n|descuento|vigente/i);
  });
});

describe("suma estimada sin valor de referencia (RN-18)", () => {
  it("dice «No informada» en cada opción", () => {
    const h = html({ vehiculo: { ...VEHICULO, sumaAsegurada: undefined } });
    expect(h.match(/Suma estimada: No informada/g)).toHaveLength(2);
  });
});

describe("comentario escrito (A2) y demasiado largo (A3, CA-11)", () => {
  it("muestra lo escrito y cuenta los caracteres", () => {
    const h = html({ comentario: "Hola María" });
    expect(h).toMatch(/<textarea[^>]*>Hola María<\/textarea>/);
    expect(h).toContain("10/500");
  });

  it("escapa el comentario como texto", () => {
    const h = html({ comentario: "<b>x</b>" });
    expect(h).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(h).not.toContain("<b>");
  });

  it("con 500 no hay error", () => {
    const h = html({ comentario: "x".repeat(500) });
    expect(h).toContain("500/500");
    expect(h).not.toContain("Superaste el máximo");
  });

  it("con 501 avisa, marca el campo, conserva lo escrito y sigue mostrando el resumen", () => {
    const h = html({ comentario: "x".repeat(501) });
    expect(h).toContain("Superaste el máximo de 500 caracteres. Acortá el comentario para generar el PDF.");
    expect(h).not.toContain("Aparece en el PDF, debajo de las opciones.");
    expect(h).toContain('aria-invalid="true"');
    expect(h).toContain("501/500");
    expect(h).toContain("x".repeat(501));
    expect(h).toContain("$ 45.300 / mes");
    expect(h.match(BOTON)?.[0]).toContain("disabled");
  });
});

describe("sin nada para resumir vuelve a la comparación (CA-2)", () => {
  it.each<[string, Partial<EstadoCotizacion>]>([
    ["sin selección", { seleccion: undefined }],
    ["selección vacía", { seleccion: [] }],
    ["sin resultado", { resultado: undefined, consultadaEn: undefined }],
    ["una clave que no es de un plan «Listo»", { seleccion: ["prov_mercantil_andina:7"] }],
    ["sin vehículo", { vehiculo: null }],
    ["sin cliente", { cliente: null }],
  ])("%s", (_caso, cambio) => {
    expect(html(cambio)).toBe("");
  });
});
