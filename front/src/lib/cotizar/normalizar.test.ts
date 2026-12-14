import { describe, expect, it } from "vitest";

import {
  anioValido,
  MAX_TEXTO,
  normalizarTexto,
  prepararBusqueda,
  textoConsultable,
} from "./normalizar";

describe("normalizar (ERP-333)", () => {
  it.each([
    ["Citroën C3", "Citroen C3"],
    ["Mercedes-Benz", "Mercedes Benz"],
    ["Honda CR-V", "Honda CR V"],
    ["palio 1.4", "palio 1 4"],
    ["  palio    fire   ", "palio fire"],
    ["Peugeot\t208\n", "Peugeot 208"],
    ["Renault Kangoo Ñandú", "Renault Kangoo Nandu"],
    ["Volkswagen Up!", "Volkswagen Up!"],
    ["", ""],
    ["   ", ""],
  ])("normalizarTexto «%s» → «%s»", (entrada, esperado) => {
    expect(normalizarTexto(entrada)).toBe(esperado);
  });

  it("normalizarTexto no corta ni cambia mayúsculas", () => {
    const largo = "Volkswagen Amarok Highline Pack 2.0 Cabina Doble";
    expect(normalizarTexto(largo)).toHaveLength(48);
    expect(normalizarTexto("PALIO")).toBe("PALIO");
  });

  it("prepararBusqueda corta 40 caracteres en 30 y elimina espacio final", () => {
    const cortado = prepararBusqueda("chevrolet agile ltz 1.4 5 puertas fullxx");
    expect(cortado.length).toBeLessThanOrEqual(MAX_TEXTO);
    expect(cortado).toBe("chevrolet agile ltz 1 4 5 puer");
    expect(prepararBusqueda("abcdefghijklmnopqrstuvwxyz123 456")).toBe("abcdefghijklmnopqrstuvwxyz123");
  });

  it.each([
    ["", false],
    ["a", false],
    [" . - ", false],
    ["ab", true],
    ["208", true],
    ["a 3", true],
  ])("textoConsultable «%s» → %s", (texto, esperado) => {
    expect(textoConsultable(texto)).toBe(esperado);
  });

  it.each([
    [1979, false],
    [1980, true],
    [2007, true],
    [2027, true],
    [2028, false],
    [2007.5, false],
    [Number.NaN, false],
  ])("anioValido(%s) → %s", (anio, esperado) => {
    const hoy = new Date("2026-12-13T12:00:00Z");
    expect(anioValido(anio, hoy)).toBe(esperado);
  });
});
