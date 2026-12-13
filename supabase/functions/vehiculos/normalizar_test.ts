import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  anioValido,
  MAX_TEXTO,
  normalizarTexto,
  prepararBusqueda,
  textoConsultable,
} from "./normalizar.ts";

const CASOS: Array<[string, string]> = [
  ["Citroën C3", "Citroen C3"], // CA-2: la tilde da 0 resultados en Mercantil
  ["Mercedes-Benz", "Mercedes Benz"], // CA-2: el guion también
  ["Honda CR-V", "Honda CR V"],
  ["palio 1.4", "palio 1 4"],
  ["  palio    fire   ", "palio fire"],
  ["Peugeot\t208\n", "Peugeot 208"],
  ["Renault Kangoo Ñandú", "Renault Kangoo Nandu"], // SUP-1: la Ñ pasa a N
  ["Volkswagen Up!", "Volkswagen Up!"],
  ["", ""],
  ["   ", ""],
];

for (const [entrada, esperado] of CASOS) {
  Deno.test(`normalizarTexto «${entrada.trim()}» → «${esperado}»`, () => {
    assertEquals(normalizarTexto(entrada), esperado);
  });
}

Deno.test("normalizarTexto no corta ni cambia mayúsculas", () => {
  const largo = "Volkswagen Amarok Highline Pack 2.0 Cabina Doble"; // 48
  assertEquals(normalizarTexto(largo).length, 48); // el punto pasa a espacio y se conserva el largo
  assertEquals(normalizarTexto("PALIO"), "PALIO");
});

Deno.test("prepararBusqueda corta un texto de 40 caracteres en 30 (CA-3)", () => {
  const texto = "chevrolet agile ltz 1.4 5 puertas full"; // 38
  const r = prepararBusqueda(texto + "xx");
  assertEquals(r.length <= MAX_TEXTO, true);
  assertEquals(r, "chevrolet agile ltz 1 4 5 puer");
});

Deno.test("prepararBusqueda no deja un espacio al final tras cortar", () => {
  const r = prepararBusqueda("abcdefghijklmnopqrstuvwxyz123 456");
  assertEquals(r, "abcdefghijklmnopqrstuvwxyz123");
});

Deno.test("textoConsultable pide al menos 2 letras o números (CA-4)", () => {
  assertEquals(textoConsultable(""), false);
  assertEquals(textoConsultable("a"), false);
  assertEquals(textoConsultable(" . - "), false);
  assertEquals(textoConsultable("ab"), true);
  assertEquals(textoConsultable("208"), true);
  assertEquals(textoConsultable("a 3"), true);
});

Deno.test("anioValido: de 1980 al año siguiente al actual, entero", () => {
  const hoy = new Date("2026-12-13T12:00:00Z");
  assertEquals(anioValido(1979, hoy), false);
  assertEquals(anioValido(1980, hoy), true);
  assertEquals(anioValido(2007, hoy), true);
  assertEquals(anioValido(2027, hoy), true);
  assertEquals(anioValido(2028, hoy), false);
  assertEquals(anioValido(2007.5, hoy), false);
  assertEquals(anioValido(NaN, hoy), false);
});
