import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/cotizar/resultado",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
vi.mock("../../lib/cotizar", () => ({ cotizadorVehiculo: { cotizar: vi.fn() } }));

import type { TarjetaCompania, VistaComparacion } from "../../lib/cotizar/comparacion";
import type { EstadoCotizacion } from "../../lib/cotizar/estado";
import type { PlanCotizado, ResultadoHub } from "../../lib/cotizar/hub";
import type { VehiculoCotizacion } from "../../lib/cotizar/vehiculo";
import { CompararPrimas, VistaCompararPrimas } from "./comparar-primas";
import { CotizacionProvider } from "./cotizacion-provider";

// Criterios de ERP-104: CA-1, CA-2, CA-3, CA-5, CA-6, CA-7, CA-10, RN-3 y RN-7 (spec 7 y 5). Textos de SUP-9.

const MERCANTIL = "prov_mercantil_andina";
const plan = (proveedorId: string, nombre: string) => (prima: number, i: number) =>
  ({ clave: `${proveedorId}:${i}`, cobertura: `Plan ${nombre} ${i}`, prima, moneda: "ARS" as const });
const listo = (proveedorId: string, nombre: string, primas: number[]): TarjetaCompania =>
  ({ proveedorId, nombre, estado: "listo", planes: primas.map(plan(proveedorId, nombre)) });
const sinPlanes = (proveedorId: string, nombre: string, estado: TarjetaCompania["estado"]): TarjetaCompania =>
  ({ proveedorId, nombre, estado, planes: [] });
const comparacion = (tarjetas: TarjetaCompania[]): VistaComparacion =>
  ({ tipo: "comparacion", tarjetas, ningunaCotiza: tarjetas.every((t) => t.estado !== "listo") });
const CARGANDO: VistaComparacion = { tipo: "cargando", companias: [MERCANTIL] };

type Opciones = Partial<{ seleccion: string[]; destacada: string | null; caducado: boolean }>;
const props = (vista: VistaComparacion, { seleccion = [], destacada = null, caducado = false }: Opciones = {}) => ({
  vista, seleccion, destacada, caducado, onAlternarPlan: vi.fn(), onReintentar: vi.fn(), onArmarPropuesta: vi.fn(), onVolver: vi.fn(),
});
const html = (vista: VistaComparacion, o: Opciones = {}) => renderToStaticMarkup(<VistaCompararPrimas {...props(vista, o)} />);

// Lo que ve el PAS: el marcado sin etiquetas.
const texto = (h: string) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const armarDeshabilitado = (h: string) => /<button[^>]*disabled=""[^>]*>Armar propuesta<\/button>/.test(h);
const cuantas = (h: string, t: string) => texto(h).split(t).length - 1;

const SUBTITULO = "Marcá una o más cotizaciones. La de menor precio queda destacada y el resto, como alternativa.";
const NOTA = "Precio por mes: prima comercial + recargos + impuestos.";
const NINGUNA = "Ninguna compañía devolvió una cotización.";
const CADUCADO = "Los precios caducaron. Estamos consultando de nuevo a las compañías.";

describe("cargando (CA-1, RN-4)", () => {
  const h = html(CARGANDO);

  it("título, «‹ Volver» a «Datos del asegurado» y «Armar propuesta»", () => {
    expect(h).toMatch(/<h1[^>]*>Comparar primas<\/h1>/);
    expect(h).toMatch(/<a[^>]*href="\/cotizar\/asegurado"[^>]*>‹ Volver<\/a>/);
    expect(texto(h)).toContain("Armar propuesta");
  });

  it("muestra subtítulo, nota de precio y una tarjeta «Cargando» por compañía consultada", () => {
    expect(texto(h)).toContain(SUBTITULO);
    expect(texto(h)).toContain(NOTA);
    expect(texto(h)).toContain("Mercantil Andina");
    expect(cuantas(h, "Consultando a la compañía…")).toBe(1);
  });

  it("«Armar propuesta» deshabilitado, sin «Reintentar» ni avisos", () => {
    expect(armarDeshabilitado(h)).toBe(true);
    expect(texto(h)).not.toContain("Reintentar");
    expect(texto(h)).not.toContain(NINGUNA);
    expect(texto(h)).not.toContain(CADUCADO);
  });
});

describe("con selección (CA-2, CA-5, CA-6, RN-7)", () => {
  const vista = comparacion([listo(MERCANTIL, "Mercantil Andina", [48900, 79400]), listo("prov_sancor", "Sancor Seguros", [45300])]);
  const h = html(vista, { seleccion: [`${MERCANTIL}:0`, "prov_sancor:0"], destacada: "prov_sancor:0" });

  it("una tarjeta por compañía con sus planes y precio mensual", () => {
    expect(texto(h)).toContain("Mercantil Andina");
    expect(texto(h)).toContain("Sancor Seguros");
    expect(texto(h)).toContain("$ 48.900 / mes");
    expect(texto(h)).toContain("$ 45.300 / mes");
  });

  it("el más barato de los marcados es la «Opción destacada» y el otro «Alternativa»", () => {
    expect(cuantas(h, "Opción destacada")).toBe(1);
    expect(cuantas(h, "Alternativa")).toBe(1);
    expect(texto(h).indexOf("Plan Sancor Seguros 0")).toBeLessThan(texto(h).indexOf("Opción destacada"));
  });

  it("con un plan marcado «Armar propuesta» se habilita; sin marcados no", () => {
    expect(armarDeshabilitado(h)).toBe(false);
    expect(armarDeshabilitado(html(vista))).toBe(true);
  });
});

describe("fallas con tarjetas «Listo» (RN-3, CA-3, CA-4)", () => {
  const vista = comparacion([
    listo(MERCANTIL, "Mercantil Andina", [48900]),
    sinPlanes("prov_sancor", "Sancor Seguros", "no_disponible"),
    sinPlanes("prov_zurich", "Zurich", "no_cotiza"),
    sinPlanes("prov_la_segunda", "La Segunda", "sin_respuesta"),
  ]);
  const h = html(vista);

  it("muestra cada estado y la comparación sigue siendo válida: no hay aviso de «Ninguna cotiza»", () => {
    for (const estado of ["Listo", "No disponible", "No cotiza", "Sin respuesta"]) expect(texto(h)).toContain(estado);
    expect(texto(h)).not.toContain(NINGUNA);
    expect(texto(h)).toContain(SUBTITULO);
  });

  it("«Reintentar» solo en «No disponible» y «Sin respuesta»", () => {
    expect(cuantas(h, "Reintentar")).toBe(2);
  });

  it("se puede marcar el plan de la tarjeta «Listo» y armar la propuesta con él", () => {
    expect(h.match(/type="checkbox"/g)).toHaveLength(1);
    expect(armarDeshabilitado(html(vista, { seleccion: [`${MERCANTIL}:0`], destacada: `${MERCANTIL}:0` }))).toBe(false);
  });
});

describe("ninguna cotiza (CA-7)", () => {
  const h = html(comparacion([sinPlanes(MERCANTIL, "Mercantil Andina", "no_disponible")]));

  it("muestra el aviso, sin subtítulo ni nota de precio, como el frame", () => {
    expect(texto(h)).toContain(NINGUNA);
    expect(texto(h)).toContain("Reintentá desde cada tarjeta o corregí el vehículo con «Volver».");
    expect(texto(h)).not.toContain(SUBTITULO);
    expect(texto(h)).not.toContain(NOTA);
  });

  it("«Armar propuesta» deshabilitado y la tarjeta ofrece «Reintentar»", () => {
    expect(armarDeshabilitado(h)).toBe(true);
    expect(cuantas(h, "Reintentar")).toBe(1);
  });
});

describe("precios caducados (CA-10)", () => {
  it("mientras consulta de nuevo avisa que los precios caducaron, sobre las tarjetas «Cargando»", () => {
    const h = html(CARGANDO, { caducado: true });
    expect(texto(h)).toContain(CADUCADO);
    expect(texto(h).indexOf(CADUCADO)).toBeLessThan(texto(h).indexOf("Consultando a la compañía…"));
    expect(armarDeshabilitado(h)).toBe(true);
  });

  it("con la respuesta nueva el aviso ya no se muestra", () => {
    expect(texto(html(comparacion([listo(MERCANTIL, "Mercantil Andina", [48900])]), { caducado: true }))).not.toContain(CADUCADO);
  });
});

// Sin jsdom no se puede tocar la pantalla: los handlers se prueban en el árbol de elementos que devuelve la vista pura.
type Elemento = ReactElement<Record<string, unknown>>;
function buscar(nodo: ReactNode, cumple: (e: Elemento) => boolean): Elemento | undefined {
  if (Array.isArray(nodo)) return nodo.map((hijo) => buscar(hijo, cumple)).find(Boolean);
  if (!isValidElement<Record<string, unknown>>(nodo)) return undefined;
  return cumple(nodo) ? nodo : buscar(nodo.props.children as ReactNode, cumple);
}

describe("acciones de la vista", () => {
  it("«Armar propuesta», «Reintentar» y las casillas llaman a quien monta la vista", () => {
    const p = props(comparacion([listo(MERCANTIL, "Mercantil Andina", [48900])]), { seleccion: [`${MERCANTIL}:0`], destacada: `${MERCANTIL}:0` });
    const arbol = VistaCompararPrimas(p);
    (buscar(arbol, (e) => e.props.children === "Armar propuesta")?.props.onClick as () => void)();
    expect(p.onArmarPropuesta).toHaveBeenCalledOnce();
    const tarjeta = buscar(arbol, (e) => e.props.tarjeta !== undefined);
    (tarjeta?.props.onReintentar as () => void)();
    (tarjeta?.props.onAlternarPlan as (clave: string) => void)(`${MERCANTIL}:0`);
    expect(p.onReintentar).toHaveBeenCalledOnce();
    expect(p.onAlternarPlan).toHaveBeenCalledWith(`${MERCANTIL}:0`);
  });
});

const CLIENTE = { id: "c1", nombre: "Andrés Molina", tipoDocumento: "DNI", numeroDocumento: "30123456" };
const VEHICULO: VehiculoCotizacion = {
  patente: "AB123CD", marca: "Chevrolet", modelo: "Onix 1.2 LT", anio: 2021, codigoPostal: "7000", localidad: "Tandil",
  uso: "particular", gnc: false, ceroKm: false, sumaAsegurada: 18400000,
};
const delHub = (cobertura: string, prima: number): PlanCotizado => ({
  proveedorId: MERCANTIL, prima, moneda: "ARS", cobertura, vigenciaDesde: "2026-12-10", vigenciaHasta: "2027-01-10", estimado: false,
});
const RESULTADO: ResultadoHub = { tipo: "ok", planes: [delHub("Terceros completo", 48900), delHub("Todo riesgo", 79400)] };

describe("CompararPrimas (con el estado de la cotización)", () => {
  const pantalla = (cambio: Partial<EstadoCotizacion>) =>
    renderToStaticMarkup(
      <CotizacionProvider inicial={{ ramo: "automotor", cliente: CLIENTE, vehiculo: VEHICULO, ...cambio }}>
        <CompararPrimas />
      </CotizacionProvider>,
    );

  it("sin resultado muestra «Cargando» sin aviso de caducados (CA-1)", () => {
    const h = pantalla({});
    expect(texto(h)).toContain("Consultando a la compañía…");
    expect(texto(h)).not.toContain(CADUCADO);
    expect(armarDeshabilitado(h)).toBe(true);
  });

  it("con un resultado vigente lo muestra con la selección anterior (CA-10)", () => {
    const h = pantalla({ resultado: RESULTADO, consultadaEn: Date.now(), seleccion: [`${MERCANTIL}:1`] });
    expect(texto(h)).toContain("Todo riesgo");
    expect(texto(h)).toContain("Opción destacada");
    expect(texto(h)).not.toContain("Consultando a la compañía…");
    expect(armarDeshabilitado(h)).toBe(false);
  });

  it("con un resultado vencido no lo muestra: avisa que caducaron y vuelve a «Cargando» (CA-10)", () => {
    const h = pantalla({ resultado: RESULTADO, consultadaEn: 0, seleccion: [`${MERCANTIL}:1`] });
    expect(texto(h)).toContain(CADUCADO);
    expect(texto(h)).toContain("Consultando a la compañía…");
    expect(texto(h)).not.toContain("Todo riesgo");
    expect(armarDeshabilitado(h)).toBe(true);
  });

  it("con una falla de la consulta entera, aunque sea reciente, vuelve a «Cargando» sin aviso de caducados (SUP-18)", () => {
    const h = pantalla({ resultado: { tipo: "timeout" }, consultadaEn: Date.now() });
    expect(texto(h)).toContain("Consultando a la compañía…");
    expect(texto(h)).not.toContain("Sin respuesta");
    expect(texto(h)).not.toContain(CADUCADO);
  });

  it("una respuesta reciente en la que ninguna compañía cotiza se muestra como «Ninguna cotiza» (SUP-18, CA-7)", () => {
    const h = pantalla({ resultado: { tipo: "ok", planes: [] }, consultadaEn: Date.now() });
    expect(texto(h)).toContain(NINGUNA);
    expect(armarDeshabilitado(h)).toBe(true);
  });

  it("sin cliente o sin vehículo no muestra nada (redirige)", () => {
    expect(pantalla({ cliente: null, vehiculo: null })).toBe("");
    expect(pantalla({ vehiculo: null })).toBe("");
  });
});
