import { describe, expect, it } from "vitest";

import { vehiculoDesdeEntrada } from "./vehiculo-entrada";
import { LOCALIDAD_MAXIMA, type VehiculoCotizacion } from "./vehiculo";

const ANIO_ACTUAL = 2026;

const VALIDO: VehiculoCotizacion = {
  patente: "AB123CD",
  marca: "VOLKSWAGEN",
  modelo: "GOL TREND",
  anio: 2020,
  codigoPostal: "7000",
  localidad: "Tandil",
  uso: "particular",
  gnc: false,
  ceroKm: false,
  sumaAsegurada: 5000000,
};

const VALIDO_INFOAUTO: VehiculoCotizacion = {
  patente: "AB123CD",
  infoauto: 180234,
  nombre: "VOLKSWAGEN GOL TREND 1.6",
  anio: 2020,
  codigoPostal: "7000",
  localidad: "Tandil",
  uso: "particular",
  gnc: false,
  ceroKm: false,
};

describe("vehiculoDesdeEntrada (revalidación en el servidor, ERP-330, ERP-333)", () => {
  it("devuelve el vehículo cuando la entrada es válida", () => {
    expect(vehiculoDesdeEntrada(VALIDO, ANIO_ACTUAL)).toEqual(VALIDO);
  });

  it("acepta un vehículo con infoauto y nombre sin marca, modelo ni suma asegurada", () => {
    const entrada = { ...VALIDO_INFOAUTO, nombre: "  VOLKSWAGEN GOL TREND 1.6 ", conductor: { dni: "1" }, marca: "EXTRA" };
    const resultado = vehiculoDesdeEntrada(entrada, ANIO_ACTUAL);
    expect(resultado).toEqual(VALIDO_INFOAUTO);
    expect(Object.keys(resultado ?? {}).sort()).toEqual(Object.keys(VALIDO_INFOAUTO).sort());
  });

  it("acepta suma asegurada ausente o menor a 100.000 (PA-3)", () => {
    const sinSuma: Record<string, unknown> = { ...VALIDO };
    delete sinSuma.sumaAsegurada;
    const rSinSuma = vehiculoDesdeEntrada(sinSuma, ANIO_ACTUAL);
    expect(rSinSuma).not.toBeNull();
    expect(rSinSuma && "sumaAsegurada" in rSinSuma).toBe(false);

    expect(vehiculoDesdeEntrada({ ...VALIDO, sumaAsegurada: 50000 }, ANIO_ACTUAL)?.sumaAsegurada).toBe(50000);
  });

  it("normaliza la patente y recorta los textos", () => {
    const entrada = { ...VALIDO, patente: " ab123cd ", marca: " VOLKSWAGEN ", localidad: " Tandil " };
    expect(vehiculoDesdeEntrada(entrada, ANIO_ACTUAL)).toEqual(VALIDO);
  });

  it("descarta las claves que el vehículo no tiene", () => {
    const entrada = { ...VALIDO, conductor: { dni: "1" }, rol: "directivo" };
    const resultado = vehiculoDesdeEntrada(entrada, ANIO_ACTUAL);
    expect(resultado).toEqual(VALIDO);
    expect(Object.keys(resultado ?? {}).sort()).toEqual(Object.keys(VALIDO).sort());
  });

  it("acepta uso comercial, GNC y 0 km", () => {
    const entrada = { ...VALIDO, uso: "comercial", gnc: true, ceroKm: true };
    expect(vehiculoDesdeEntrada(entrada, ANIO_ACTUAL)).toEqual(entrada);
  });

  it.each([null, undefined, "texto", 5, true, [], [VALIDO]])("rechaza una entrada que no es un objeto: %j", (entrada) => {
    expect(vehiculoDesdeEntrada(entrada, ANIO_ACTUAL)).toBeNull();
  });

  it.each([
    ["patente con formato inválido", { patente: "1234" }],
    ["patente que no es texto", { patente: 123 }],
    ["marca vacía", { marca: "  " }],
    ["marca que no es texto", { marca: 5 }],
    ["modelo vacío", { modelo: "" }],
    ["modelo que no es texto", { modelo: null }],
    ["año como texto", { anio: "2020" }],
    ["año con decimales", { anio: 2020.5 }],
    ["año anterior al mínimo", { anio: 1979 }],
    ["año posterior al máximo", { anio: ANIO_ACTUAL + 2 }],
    ["año NaN", { anio: Number.NaN }],
    ["código postal de 3 dígitos", { codigoPostal: "700" }],
    ["código postal numérico", { codigoPostal: 7000 }],
    ["localidad vacía", { localidad: " " }],
    ["localidad más larga que el tope del hub", { localidad: "x".repeat(LOCALIDAD_MAXIMA + 1) }],
    ["localidad que no es texto", { localidad: 5 }],
    ["uso desconocido", { uso: "oficial" }],
    ["GNC como texto", { gnc: "true" }],
    ["GNC ausente", { gnc: undefined }],
    ["0 km como número", { ceroKm: 0 }],
    ["suma como texto", { sumaAsegurada: "5000000" }],
    ["suma cero", { sumaAsegurada: 0 }],
    ["suma con decimales", { sumaAsegurada: 100000.5 }],
    ["suma negativa", { sumaAsegurada: -5000000 }],
    ["suma infinita", { sumaAsegurada: Number.POSITIVE_INFINITY }],
    ["suma NaN", { sumaAsegurada: Number.NaN }],
    ["nombre sin infoauto", { nombre: "GOL TREND" }],
  ])("rechaza: %s", (_nombre, cambio) => {
    expect(vehiculoDesdeEntrada({ ...VALIDO, ...cambio }, ANIO_ACTUAL)).toBeNull();
  });

  it.each([
    ["infoauto cero", { infoauto: 0 }],
    ["infoauto negativo", { infoauto: -1 }],
    ["infoauto decimal", { infoauto: 1.5 }],
    ["infoauto texto", { infoauto: "123" }],
    ["infoauto mayor al tope", { infoauto: 1_000_000_000 }],
    ["nombre ausente con infoauto", { nombre: undefined }],
    ["nombre vacío con infoauto", { nombre: "   " }],
    ["nombre no texto con infoauto", { nombre: 123 }],
  ])("rechaza vehículo de catálogo inválido: %s", (_nombre, cambio) => {
    expect(vehiculoDesdeEntrada({ ...VALIDO_INFOAUTO, ...cambio }, ANIO_ACTUAL)).toBeNull();
  });

  it("rechaza una entrada a la que le falta un campo obligatorio", () => {
    const incompleto: Record<string, unknown> = { ...VALIDO };
    delete incompleto.localidad;
    expect(vehiculoDesdeEntrada(incompleto, ANIO_ACTUAL)).toBeNull();
  });

  it("el año máximo es el actual más uno", () => {
    expect(vehiculoDesdeEntrada({ ...VALIDO, anio: ANIO_ACTUAL + 1 }, ANIO_ACTUAL)).not.toBeNull();
  });
});
