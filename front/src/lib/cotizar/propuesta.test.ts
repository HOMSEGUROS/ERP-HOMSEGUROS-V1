import { describe, expect, it } from "vitest";

import type { ClienteCotizacion } from "./estado";
import type { PlanCotizado, ResultadoHub } from "./hub";
import {
  compararPrecios,
  leerEntradaPropuesta,
  MAX_COMENTARIO,
  nombreDelArchivo,
  opcionesDePlanes,
  planesMarcados,
  resumenDePropuesta,
  rotulos,
  textoCambio,
  textoDocumento,
  textoFecha,
  textoHora,
  textoSumaEstimada,
  textoUsoYLugar,
  textoVehiculo,
  validarComentario,
} from "./propuesta";
import { formatearPrima } from "./resultado";
import type { VehiculoCotizacion } from "./vehiculo";

const MERCANTIL = "prov_mercantil_andina";

const plan = (cambio: Partial<PlanCotizado> = {}): PlanCotizado => ({
  proveedorId: MERCANTIL,
  prima: 21480,
  moneda: "ARS",
  cobertura: "Responsabilidad civil",
  vigenciaDesde: "2026-12-10",
  vigenciaHasta: "2027-01-10",
  estimado: false,
  ...cambio,
});

const CLIENTE: ClienteCotizacion = { id: "c1", nombre: "Andrés Molina", tipoDocumento: "DNI", numeroDocumento: "30123456" };
const VEHICULO: VehiculoCotizacion = {
  patente: "AA111AA",
  anio: 2020,
  codigoPostal: "1425",
  localidad: "Tandil",
  uso: "particular",
  gnc: false,
  ceroKm: false,
};
const AHORA = Date.UTC(2026, 11, 18, 15, 0);

const resultado = (...planes: PlanCotizado[]): ResultadoHub => ({ tipo: "ok", planes });
const R3 = resultado(
  plan({ prima: 30000, cobertura: "Todo riesgo" }),
  plan({ prima: 21480.456, cobertura: "Terceros completo" }),
  plan({ prima: 25000, cobertura: "Responsabilidad civil" }),
);
const estado = (cambio = {}) => ({
  cliente: CLIENTE,
  vehiculo: VEHICULO,
  resultado: R3,
  seleccion: [`${MERCANTIL}:0`, `${MERCANTIL}:1`, `${MERCANTIL}:2`],
  consultadaEn: AHORA,
  comentario: undefined as string | undefined,
  ...cambio,
});

describe("validarComentario", () => {
  it("acepta 500 caracteres", () => {
    expect(validarComentario("x".repeat(MAX_COMENTARIO))).toEqual({ ok: true, comentario: "x".repeat(MAX_COMENTARIO) });
  });
  it("rechaza 501", () => {
    expect(validarComentario("x".repeat(MAX_COMENTARIO + 1))).toEqual({ ok: false });
  });
  it("recorta los bordes", () => {
    expect(validarComentario("  Hola  ")).toEqual({ ok: true, comentario: "Hola" });
  });
  it("vacío o solo espacios es null", () => {
    expect(validarComentario("")).toEqual({ ok: true, comentario: null });
    expect(validarComentario("   \n ")).toEqual({ ok: true, comentario: null });
  });
});

describe("rotulos", () => {
  it("la de menor prima es destacada", () => {
    expect(rotulos([{ prima: 30 }, { prima: 10 }, { prima: 20 }])).toEqual(["alternativa", "destacada", "alternativa"]);
  });
  it("con empate gana la primera", () => {
    expect(rotulos([{ prima: 10 }, { prima: 10 }])).toEqual(["destacada", "alternativa"]);
  });
  it("compara las primas ya redondeadas a 2 decimales, como la base", () => {
    expect(rotulos([{ prima: 10.004 }, { prima: 10.001 }])).toEqual(["destacada", "alternativa"]);
  });
  it("una sola opción es destacada", () => {
    expect(rotulos([{ prima: 5 }])).toEqual(["destacada"]);
  });
});

describe("opcionesDePlanes", () => {
  it("pone la destacada primero y deja el resto en el orden de la respuesta", () => {
    const o = opcionesDePlanes([plan({ prima: 30, cobertura: "A" }), plan({ prima: 10, cobertura: "B" }), plan({ prima: 20, cobertura: "C" })], null);
    expect(o.map((x) => [x.cobertura, x.rotulo])).toEqual([
      ["B", "destacada"],
      ["A", "alternativa"],
      ["C", "alternativa"],
    ]);
  });
  it("redondea la prima y trae el nombre de la compañía", () => {
    const [o] = opcionesDePlanes([plan({ prima: 21480.456 })], null);
    expect(o.prima).toBe(21480.46);
    expect(o.compania).toBe("Mercantil Andina");
  });
  it("con Sancor y Mercantil juntos, cada opción lleva su nombre y la misma suma estimada", () => {
    const o = opcionesDePlanes([plan({ prima: 30 }), plan({ prima: 10, proveedorId: "prov_sancor_seguros" })], 7524000);
    expect(o.map((x) => [x.compania, x.sumaEstimada])).toEqual([
      ["Sancor Seguros", 7524000],
      ["Mercantil Andina", 7524000],
    ]);
  });
  it.each([100.005, 1.005, 21480.456, 99.995, 10.004])("guarda el mismo precio que mostró la comparación: %s", (prima) => {
    const [o] = opcionesDePlanes([plan({ prima })], null);
    expect(formatearPrima(o.prima, o.moneda)).toBe(formatearPrima(prima, "ARS"));
  });
});

describe("resumenDePropuesta", () => {
  const resumen = (cambio = {}) => {
    const r = resumenDePropuesta(estado(cambio));
    return r.ok ? r.resumen : null;
  };
  it("arma el resumen con la destacada primero", () => {
    const r = resumen();
    expect(r?.ramo).toBe("automotor");
    expect(r?.cotizadaEn).toBe(AHORA);
    expect(r?.opciones.map((o) => [o.cobertura, o.prima, o.rotulo])).toEqual([
      ["Terceros completo", 21480.46, "destacada"],
      ["Todo riesgo", 30000, "alternativa"],
      ["Responsabilidad civil", 25000, "alternativa"],
    ]);
    expect(r?.comentario).toBeNull();
  });
  it("la suma estimada es el valor de referencia del vehículo, y null si no lo trae (RN-18)", () => {
    const conSuma = resumen({ vehiculo: { ...VEHICULO, sumaAsegurada: 7524000 } });
    expect(conSuma?.opciones.map((o) => o.sumaEstimada)).toEqual([7524000, 7524000, 7524000]);
    expect(resumen()?.opciones.map((o) => o.sumaEstimada)).toEqual([null, null, null]);
  });
  it("incluye solo los planes elegidos", () => {
    const r = resumen({ seleccion: [`${MERCANTIL}:2`] });
    expect(r?.opciones).toHaveLength(1);
    expect(r?.opciones[0].rotulo).toBe("destacada");
  });
  it("sin cliente, sin vehículo, sin planes elegidos o sin hora falla como incompleta", () => {
    for (const cambio of [
      { cliente: null },
      { vehiculo: null },
      { seleccion: [] },
      { seleccion: undefined },
      { consultadaEn: undefined },
      { resultado: undefined },
    ]) {
      expect(resumenDePropuesta(estado(cambio))).toEqual({ ok: false, motivo: "incompleta" });
    }
  });
  it("ignora un plan estimado o con error aunque esté en la selección", () => {
    const r = resultado(plan({ estimado: true }), plan({ prima: 0, error: "x", cobertura: "" }));
    expect(resumenDePropuesta(estado({ resultado: r, seleccion: [`${MERCANTIL}:0`, `${MERCANTIL}:1`] }))).toEqual({
      ok: false,
      motivo: "incompleta",
    });
  });
  it("lleva el comentario recortado, y null si está vacío", () => {
    expect(resumen({ comentario: "  Hola " })?.comentario).toBe("Hola");
    expect(resumen({ comentario: "  " })?.comentario).toBeNull();
  });
  it("un comentario de 500 pasa y uno de 501 falla, sin devolver resumen", () => {
    expect(resumen({ comentario: "x".repeat(MAX_COMENTARIO) })?.comentario).toBe("x".repeat(MAX_COMENTARIO));
    expect(resumenDePropuesta(estado({ comentario: "x".repeat(MAX_COMENTARIO + 1) }))).toEqual({
      ok: false,
      motivo: "comentario_largo",
    });
  });
});

describe("textos del resumen y del PDF", () => {
  it.each([
    ["DNI", "30123456", "DNI 30.123.456"],
    ["DNI", "5123456", "DNI 5.123.456"],
    ["CUIT", "20301234569", "CUIT 20301234569"],
    ["PAS", "AAB123456", "PAS AAB123456"],
  ])("documento %s %s", (tipoDocumento, numeroDocumento, esperado) => {
    expect(textoDocumento({ nombre: "X", tipoDocumento, numeroDocumento })).toBe(esperado);
  });
  it("vehículo del catálogo, con marca y modelo, y sin ninguno", () => {
    expect(textoVehiculo({ ...VEHICULO, nombre: "Volkswagen Gol Trend 1.6", anio: 2019 })).toBe("Volkswagen Gol Trend 1.6 · 2019");
    expect(textoVehiculo({ ...VEHICULO, marca: "Chevrolet", modelo: "Onix", anio: 2021 })).toBe("Chevrolet Onix · 2021");
    expect(textoVehiculo({ ...VEHICULO, anio: 2020 })).toBe("2020");
  });
  it("uso y lugar", () => {
    expect(textoUsoYLugar({ ...VEHICULO, uso: "comercial" })).toBe("Uso comercial · CP 1425, Tandil");
  });
  it("suma estimada con y sin valor", () => {
    expect(textoSumaEstimada(7524000)).toBe("$ 7.524.000");
    expect(textoSumaEstimada(null)).toBe("No informada");
  });
  it("hora y fecha son las de Argentina: 02:05 UTC del 19 es el 18 a las 23:05", () => {
    const ms = Date.UTC(2026, 11, 19, 2, 5);
    expect(textoHora(ms)).toBe("23:05");
    expect(textoFecha(ms)).toBe("18/12/2026");
    expect(textoHora(Date.UTC(2026, 11, 19, 3, 0))).toBe("00:00");
  });
});

describe("leerEntradaPropuesta", () => {
  const entrada = (cambio: Record<string, unknown> = {}) => ({
    cliente: CLIENTE,
    vehiculo: VEHICULO,
    planes: [plan(), plan({ prima: 30000 })],
    consultadaEn: AHORA,
    ...cambio,
  });

  it("devuelve la entrada tipada, sin tocar el vehículo", () => {
    const e = leerEntradaPropuesta(entrada({ comentario: " Hola ", cotizacionId: "abc" }));
    expect(e).toMatchObject({ cotizacionId: "abc", comentario: "Hola", consultadaEn: AHORA, vehiculo: VEHICULO });
    expect(e?.planes).toHaveLength(2);
    expect(e?.cliente).toEqual(CLIENTE);
  });
  it("el comentario ausente es null y cotizacionId puede faltar", () => {
    const e = leerEntradaPropuesta(entrada());
    expect(e?.comentario).toBeNull();
    expect(e).not.toHaveProperty("cotizacionId");
  });
  it("conserva el DNI del conductor normalizado y rechaza uno inválido", () => {
    expect(leerEntradaPropuesta(entrada({ dniConductor: "30.111.222" }))?.dniConductor).toBe("30111222");
    expect(leerEntradaPropuesta(entrada({ dniConductor: "123" }))).toBeNull();
    expect(leerEntradaPropuesta(entrada())).not.toHaveProperty("dniConductor");
  });
  it("descarta claves de más", () => {
    const e = leerEntradaPropuesta(entrada({ planes: [{ ...plan(), extra: 1 }], cliente: { ...CLIENTE, rol: "admin" } }));
    expect(e?.planes[0]).not.toHaveProperty("extra");
    expect(e?.cliente).not.toHaveProperty("rol");
  });
  it("rechaza lo que no es un objeto", () => {
    for (const x of [null, undefined, 5, "x", []]) expect(leerEntradaPropuesta(x)).toBeNull();
  });
  it("rechaza un plan estimado, con error, con prima 0 o negativa, o con prima que redondea a 0", () => {
    expect(leerEntradaPropuesta(entrada({ planes: [plan({ estimado: true })] }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ planes: [plan({ error: "x" })] }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ planes: [plan({ prima: 0 })] }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ planes: [plan({ prima: -5 })] }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ planes: [plan({ prima: 0.004 })] }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ planes: [plan({ prima: Number.NaN })] }))).toBeNull();
  });
  it("rechaza una moneda inválida y un plan sin `estimado`", () => {
    expect(leerEntradaPropuesta(entrada({ planes: [{ ...plan(), moneda: "EUR" }] }))).toBeNull();
    const { estimado: _e, ...sinEstimado } = plan();
    expect(leerEntradaPropuesta(entrada({ planes: [sinEstimado] }))).toBeNull();
  });
  it("rechaza 0 planes y 51 planes, y acepta 50", () => {
    expect(leerEntradaPropuesta(entrada({ planes: [] }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ planes: Array.from({ length: 51 }, () => plan()) }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ planes: Array.from({ length: 50 }, () => plan()) }))).not.toBeNull();
  });
  it("rechaza un comentario largo o que no es texto", () => {
    expect(leerEntradaPropuesta(entrada({ comentario: "x".repeat(501) }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ comentario: 5 }))).toBeNull();
  });
  it("rechaza una `consultadaEn` que no es número", () => {
    expect(leerEntradaPropuesta(entrada({ consultadaEn: "2026-12-18T15:00:00Z" }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ consultadaEn: Number.POSITIVE_INFINITY }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ consultadaEn: undefined }))).toBeNull();
  });
  it("rechaza un cliente sin nombre o documento, o con tipos incorrectos", () => {
    expect(leerEntradaPropuesta(entrada({ cliente: { ...CLIENTE, nombre: " " } }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ cliente: { ...CLIENTE, numeroDocumento: 30123456 } }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ cliente: { ...CLIENTE, email: 5 } }))).toBeNull();
    expect(leerEntradaPropuesta(entrada({ cliente: null }))).toBeNull();
  });
});

describe("compararPrecios (RN-7, CA-10)", () => {
  const A = plan({ cobertura: "A", prima: 100 });
  const B = plan({ cobertura: "B", prima: 200 });

  it("sin cambios devuelve los planes nuevos en el orden elegido, aunque la respuesta venga en otro", () => {
    const nuevos = [{ ...B, vigenciaHasta: "2028-01-01" }, plan({ cobertura: "C" }), { ...A }];
    const r = compararPrecios([A, B], nuevos);
    expect(r).toEqual({ planes: [nuevos[2], nuevos[0]], seleccion: [`${MERCANTIL}:2`, `${MERCANTIL}:0`], cambios: [] });
    expect(r.planes[0]).toBe(nuevos[2]);
  });

  it("una diferencia menor a un centavo no es un cambio: el PAS ve el mismo precio", () => {
    expect(compararPrecios([plan({ prima: 45300.505 })], [plan({ prima: 45300.51 })]).cambios).toEqual([]);
    expect(compararPrecios([plan({ prima: 45300.5 })], [plan({ prima: 45300.51 })]).cambios).toHaveLength(1);
  });

  it("avisa solo del que cambió de prima o de moneda, con el antes y el ahora", () => {
    const r = compararPrecios([A, B], [{ ...A, moneda: "USD" }, B]);
    expect(r.cambios).toEqual([
      { proveedorId: MERCANTIL, cobertura: "A", antes: { prima: 100, moneda: "ARS" }, ahora: { prima: 100, moneda: "USD" } },
    ]);
    expect(r.seleccion).toEqual([`${MERCANTIL}:0`, `${MERCANTIL}:1`]);
  });

  it.each<[string, PlanCotizado[]]>([
    ["no viene", []],
    ["viene con error", [{ ...A, prima: 0, error: "sin respuesta del proveedor" }]],
    ["viene estimado", [{ ...A, estimado: true }]],
    ["es de otra compañía", [{ ...A, proveedorId: "prov_sancor_seguros" }]],
  ])("un plan que %s sale de la selección y no lleva «ahora»", (_caso, nuevos) => {
    const r = compararPrecios([A], nuevos);
    expect(r).toEqual({ planes: [], seleccion: [], cambios: [{ proveedorId: MERCANTIL, cobertura: "A", antes: { prima: 100, moneda: "ARS" } }] });
  });

  it("con la cobertura repetida empareja primero el que cuesta igual y no usa el mismo plan dos veces", () => {
    const caro = { ...A, prima: 300 };
    const r = compararPrecios([A, caro], [caro, { ...A, prima: 110 }]);
    expect(r.seleccion).toEqual([`${MERCANTIL}:1`, `${MERCANTIL}:0`]);
    expect(r.cambios).toEqual([{ proveedorId: MERCANTIL, cobertura: "A", antes: { prima: 100, moneda: "ARS" }, ahora: { prima: 110, moneda: "ARS" } }]);
    expect(compararPrecios([A, { ...A }], [A]).cambios).toHaveLength(1);
  });

  it("con la cobertura repetida, si el elegido cambió de precio toma el más cercano y no el primero", () => {
    const r = compararPrecios([A], [{ ...A, moneda: "USD" }, { ...A, prima: 200 }, { ...A, prima: 120 }]);
    expect(r.seleccion).toEqual([`${MERCANTIL}:2`]);
    expect(r.cambios[0].ahora).toEqual({ prima: 120, moneda: "ARS" });
  });
});

describe("planesMarcados", () => {
  it("devuelve los planes completos de la selección, sin los que no se pueden marcar", () => {
    const planes = [plan({ cobertura: "A" }), plan({ cobertura: "B", estimado: true }), plan({ cobertura: "C" })];
    const seleccion = [2, 1, 0, 9].map((i) => `${MERCANTIL}:${i}`);
    expect(planesMarcados({ resultado: resultado(...planes), seleccion })).toEqual([planes[0], planes[2]]);
    expect(planesMarcados({ resultado: { tipo: "timeout" }, seleccion })).toEqual([]);
    expect(planesMarcados({})).toEqual([]);
  });
});

describe("textos de la generación", () => {
  const cambio = { proveedorId: MERCANTIL, cobertura: "Terceros", antes: { prima: 48900, moneda: "ARS" } } as const;

  it("textoCambio dice el antes y el ahora, o que ya no está (A6)", () => {
    expect(textoCambio({ ...cambio, ahora: { prima: 46800.5, moneda: "ARS" } })).toBe("Mercantil Andina · Terceros: antes $\u00a048.900, ahora $\u00a046.800,50");
    expect(textoCambio(cambio)).toBe("Mercantil Andina · Terceros: ya no está disponible");
  });

  it("el nombre del archivo lleva el nombre del cliente (SUP-13)", () => {
    expect(nombreDelArchivo(" María Fernández ")).toBe("Propuesta María Fernández.pdf");
  });
});

it("ERP-342: el DNI del conductor no se incorpora a la propuesta", () => {
  const resumen = resumenDePropuesta(estado({ dniConductor: "12345678" }));
  expect(resumen.ok).toBe(true);
  expect(JSON.stringify(resumen)).not.toContain("12345678");
});
