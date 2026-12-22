// Paridad de la «opción destacada» entre el front y `registrar_propuesta` (ERP-95, RN-9).
// Los mismos casos corren en la base en supabase/tests/propuesta_paridad_destacada.sql. Acá se comprueba que
// el front elige lo que dice cada caso y que el bloque de casos de ese archivo es idéntico a éste.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { destacada } from "./comparacion";
import type { PlanCotizado, ResultadoHub } from "./hub";
import { opcionesDePlanes, rotulos } from "./propuesta";

interface Caso {
  nombre: string;
  primas: number[];
  // Posición (desde 0) de la opción destacada.
  destacada: number;
}

const ARCHIVO_SQL = resolve(process.cwd(), "../supabase/tests/propuesta_paridad_destacada.sql");

function casosDelSql(): Caso[] {
  const texto = readFileSync(ARCHIVO_SQL, "utf8");
  const partes = texto.split("$casos$");
  if (partes.length !== 3) throw new Error("El SQL de paridad debe tener un único bloque entre marcas $casos$");
  return JSON.parse(partes[1]) as Caso[];
}

const CASOS = casosDelSql();

const plan = (prima: number, i: number): PlanCotizado => ({
  proveedorId: "prov_mercantil_andina",
  prima,
  moneda: "ARS",
  cobertura: `Plan ${i}`,
  vigenciaDesde: "2026-12-10",
  vigenciaHasta: "2027-01-10",
  estimado: false,
});

describe("paridad de la destacada con registrar_propuesta", () => {
  it("el SQL trae casos, incluidos los de mitad hacia arriba", () => {
    expect(CASOS.length).toBeGreaterThanOrEqual(10);
    expect(CASOS.map((c) => c.nombre).join("\n")).toContain("1.005");
  });

  it.each(CASOS)("rotulos elige la misma que la base: $nombre", ({ primas, destacada: esperada }) => {
    expect(rotulos(primas.map((prima) => ({ prima }))).indexOf("destacada")).toBe(esperada);
  });

  it.each(CASOS)("destacada() elige la misma que la base: $nombre", ({ primas, destacada: esperada }) => {
    const resultado: ResultadoHub = { tipo: "ok", planes: primas.map(plan) };
    const seleccion = primas.map((_, i) => `prov_mercantil_andina:${i}`);
    expect(destacada(resultado, seleccion)).toBe(`prov_mercantil_andina:${esperada}`);
  });

  it.each(CASOS)("opcionesDePlanes marca una sola, la misma que la base: $nombre", ({ primas, destacada: esperada }) => {
    const opciones = opcionesDePlanes(primas.map(plan), null);
    expect(opciones.filter((o) => o.rotulo === "destacada")).toHaveLength(1);
    expect(opciones[0].rotulo).toBe("destacada");
    expect(opciones[0].cobertura).toBe(`Plan ${esperada}`);
  });
});
