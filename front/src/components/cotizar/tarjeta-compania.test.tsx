import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { PlanComparable, TarjetaCompania as DatosTarjeta } from "../../lib/cotizar/comparacion";
import { TarjetaCompania, type TarjetaVisible } from "./tarjeta-compania";

// Criterios de ERP-104: CA-2, CA-4, CA-5, CA-6, RN-4 y RN-6 (spec 7 y 5). Textos de SUP-9.

const TERCEROS: PlanComparable = { clave: "prov_mercantil_andina:0", cobertura: "Terceros completo", prima: 48900, moneda: "ARS" };
const TODO_RIESGO: PlanComparable = { clave: "prov_mercantil_andina:1", cobertura: "Todo riesgo", prima: 79400, moneda: "ARS" };

const LISTO: DatosTarjeta = {
  proveedorId: "prov_mercantil_andina",
  nombre: "Mercantil Andina",
  estado: "listo",
  planes: [TERCEROS, TODO_RIESGO],
};
const sinPlanes = (estado: DatosTarjeta["estado"], motivo?: string): DatosTarjeta => ({
  proveedorId: "prov_mercantil_andina",
  nombre: "Mercantil Andina",
  estado,
  planes: [],
  ...(motivo === undefined ? {} : { motivo }),
});
const CARGANDO: TarjetaVisible = { estado: "cargando", nombre: "Mercantil Andina" };

interface Opciones {
  seleccion?: string[];
  destacada?: string | null;
  onAlternarPlan?: (clave: string) => void;
  onReintentar?: () => void;
}

const props = (tarjeta: TarjetaVisible, o: Opciones = {}) => ({
  tarjeta,
  seleccion: o.seleccion ?? [],
  destacada: o.destacada ?? null,
  onAlternarPlan: o.onAlternarPlan ?? vi.fn(),
  onReintentar: o.onReintentar ?? vi.fn(),
});

const html = (tarjeta: TarjetaVisible, o: Opciones = {}) => renderToStaticMarkup(<TarjetaCompania {...props(tarjeta, o)} />);

const hayReintentar = (h: string) => /<button[^>]*>Reintentar<\/button>/.test(h);
const casillas = (h: string) => h.match(/<input[^>]*type="checkbox"[^>]*>/g) ?? [];

// Sin jsdom en el repo: se busca en el árbol que devuelve la tarjeta el elemento que lleva el texto y se llama a su handler.
function buscar(nodo: ReactNode, cumple: (e: ReactElement<Record<string, unknown>>) => boolean): ReactElement<Record<string, unknown>> | undefined {
  if (Array.isArray(nodo)) {
    for (const hijo of nodo) {
      const encontrado = buscar(hijo, cumple);
      if (encontrado) return encontrado;
    }
    return undefined;
  }
  if (!isValidElement<Record<string, unknown>>(nodo)) return undefined;
  if (cumple(nodo)) return nodo;
  return buscar(nodo.props.children as ReactNode, cumple);
}

describe("TarjetaCompania, los cinco estados (RN-4, CA-2)", () => {
  it.each<[string, TarjetaVisible, string]>([
    ["Cargando", CARGANDO, "Cargando"],
    ["Listo", LISTO, "Listo"],
    ["No disponible", sinPlanes("no_disponible"), "No disponible"],
    ["Sin respuesta", sinPlanes("sin_respuesta"), "Sin respuesta"],
    ["No cotiza", sinPlanes("no_cotiza", "vehículo no encontrado"), "No cotiza"],
  ])("%s muestra el nombre de la compañía y su estado", (_nombre, tarjeta, estado) => {
    const h = html(tarjeta);
    expect(h).toContain("Mercantil Andina");
    expect(h).toContain(`${estado}</span>`);
  });

  it("Cargando avisa que consulta, sin precio, casilla ni «Reintentar»", () => {
    const h = html(CARGANDO);
    expect(h).toContain("Consultando a la compañía…");
    expect(h).not.toContain("/ mes");
    expect(casillas(h)).toHaveLength(0);
    expect(hayReintentar(h)).toBe(false);
  });

  it("No disponible dice que la compañía devolvió un error y ofrece «Reintentar»", () => {
    const h = html(sinPlanes("no_disponible"));
    expect(h).toContain("La compañía devolvió un error.");
    expect(hayReintentar(h)).toBe(true);
    expect(casillas(h)).toHaveLength(0);
  });

  it("Sin respuesta dice que no respondió a tiempo y ofrece «Reintentar»", () => {
    const h = html(sinPlanes("sin_respuesta"));
    expect(h).toContain("No respondió a tiempo.");
    expect(hayReintentar(h)).toBe(true);
    expect(casillas(h)).toHaveLength(0);
  });
});

describe("Listo: un plan por fila con casilla y precio mensual (CA-2, CA-5, RN-6)", () => {
  const h = html(LISTO);

  it("una casilla por plan, con la cobertura como etiqueta", () => {
    expect(casillas(h)).toHaveLength(2);
    expect(h).toContain("Terceros completo");
    expect(h).toContain("Todo riesgo");
  });

  it("cada plan muestra su precio por mes", () => {
    expect(h).toContain("$ 48.900 / mes");
    expect(h).toContain("$ 79.400 / mes");
  });

  it("no ofrece «Reintentar» ni muestra rótulos sin planes marcados", () => {
    expect(hayReintentar(h)).toBe(false);
    expect(h).not.toContain("Opción destacada");
    expect(h).not.toContain("Alternativa");
  });

  it("la casilla refleja la selección", () => {
    const marcada = casillas(html(LISTO, { seleccion: [TODO_RIESGO.clave] }));
    expect(marcada[0]).not.toMatch(/ checked=""/);
    expect(marcada[1]).toMatch(/ checked=""/);
  });

  it("tocar la casilla avisa la clave de ese plan", () => {
    const onAlternarPlan = vi.fn();
    const arbol = TarjetaCompania(props(LISTO, { onAlternarPlan }));
    const casilla = buscar(arbol, (e) => e.props.label === "Todo riesgo");
    (casilla?.props.onChange as () => void)();
    expect(onAlternarPlan).toHaveBeenCalledExactlyOnceWith(TODO_RIESGO.clave);
  });
});

describe("Rótulos de los planes marcados (CA-6)", () => {
  it("el marcado que es la destacada dice «Opción destacada» y el otro, «Alternativa»", () => {
    const h = html(LISTO, { seleccion: [TERCEROS.clave, TODO_RIESGO.clave], destacada: TERCEROS.clave });
    expect(h.indexOf("Opción destacada")).toBeGreaterThan(h.indexOf("Terceros completo"));
    expect(h.indexOf("Opción destacada")).toBeLessThan(h.indexOf("Todo riesgo"));
    expect(h.indexOf("Alternativa")).toBeGreaterThan(h.indexOf("Todo riesgo"));
  });

  it("sigue a la destacada que recibe, aunque no sea el primer plan", () => {
    const h = html(LISTO, { seleccion: [TERCEROS.clave, TODO_RIESGO.clave], destacada: TODO_RIESGO.clave });
    expect(h.indexOf("Alternativa")).toBeLessThan(h.indexOf("Todo riesgo"));
    expect(h.indexOf("Opción destacada")).toBeGreaterThan(h.indexOf("Todo riesgo"));
  });

  it("un plan sin marcar no lleva rótulo, aunque otra tarjeta tenga la destacada", () => {
    const h = html(LISTO, { seleccion: ["prov_otra:0"], destacada: "prov_otra:0" });
    expect(h).not.toContain("Opción destacada");
    expect(h).not.toContain("Alternativa");
  });

  it("un único marcado es la destacada", () => {
    const h = html(LISTO, { seleccion: [TODO_RIESGO.clave], destacada: TODO_RIESGO.clave });
    expect(h).toContain("Opción destacada");
    expect(h).not.toContain("Alternativa");
  });
});

describe("No cotiza (CA-4)", () => {
  it("muestra el motivo de la compañía, sin casilla ni «Reintentar»", () => {
    const h = html(sinPlanes("no_cotiza", "vehículo no encontrado"));
    expect(h).toContain("vehículo no encontrado");
    expect(h).not.toContain("El vehículo no se puede cotizar en esta compañía.");
    expect(hayReintentar(h)).toBe(false);
    expect(casillas(h)).toHaveLength(0);
  });

  it("sin motivo usa el motivo por defecto", () => {
    expect(html(sinPlanes("no_cotiza"))).toContain("El vehículo no se puede cotizar en esta compañía.");
  });

  it("el motivo se muestra como texto, no como HTML", () => {
    const h = html(sinPlanes("no_cotiza", '<img src=x onerror="alert(1)">'));
    expect(h).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(h).not.toContain("<img");
  });
});

describe("«Reintentar» (CA-3, PA-6)", () => {
  it.each<[string, DatosTarjeta]>([
    ["No disponible", sinPlanes("no_disponible")],
    ["Sin respuesta", sinPlanes("sin_respuesta")],
  ])("en %s llama a onReintentar una vez", (_nombre, tarjeta) => {
    const onReintentar = vi.fn();
    const boton = buscar(TarjetaCompania(props(tarjeta, { onReintentar })), (e) => e.props.children === "Reintentar");
    (boton?.props.onClick as () => void)();
    expect(onReintentar).toHaveBeenCalledOnce();
  });
});
