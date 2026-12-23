import { describe, expect, it } from "vitest";

import {
  alEntrar,
  destacada,
  planesElegidos,
  VIGENCIA_COTIZACION_MS,
  vigente,
  vistaDeComparacion,
  type TarjetaCompania,
} from "./comparacion";
import type { PlanCotizado, ResultadoHub } from "./hub";

const SANCOR = "prov_sancor_seguros";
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

// Así llega un plan de una compañía que falló: prima 0, textos vacíos y el motivo en `error`.
const fallado = (error: string, cambio: Partial<PlanCotizado> = {}) =>
  plan({ prima: 0, cobertura: "", vigenciaDesde: "", vigenciaHasta: "", error, ...cambio });

const ok = (...planes: PlanCotizado[]): ResultadoHub => ({ tipo: "ok", planes });

function tarjetas(resultado: ResultadoHub): TarjetaCompania[] {
  const vista = vistaDeComparacion(resultado);
  if (vista.tipo !== "comparacion") throw new Error("se esperaba la comparación");
  return vista.tarjetas;
}

const sinPlanes = (estado: TarjetaCompania["estado"], motivo?: string, proveedorId = MERCANTIL, nombre = "Mercantil Andina") => ({
  proveedorId,
  nombre,
  estado,
  planes: [],
  ...(motivo === undefined ? {} : { motivo }),
});

describe("vistaDeComparacion: planes de una compañía", () => {
  it("sin resultado todavía, todas las compañías consultadas están «cargando»", () => {
    expect(vistaDeComparacion()).toEqual({ tipo: "cargando", companias: [MERCANTIL, SANCOR] });
  });

  it("planes válidos son «listo», un plan por cada uno, con su clave", () => {
    const vista = vistaDeComparacion(ok(plan(), plan({ cobertura: "Terceros completo", prima: 30500 })));
    expect(vista).toEqual({
      tipo: "comparacion",
      ningunaCotiza: false,
      tarjetas: [
        {
          proveedorId: MERCANTIL,
          nombre: "Mercantil Andina",
          estado: "listo",
          planes: [
            { clave: `${MERCANTIL}:0`, cobertura: "Responsabilidad civil", prima: 21480, moneda: "ARS" },
            { clave: `${MERCANTIL}:1`, cobertura: "Terceros completo", prima: 30500, moneda: "ARS" },
          ],
        },
      ],
    });
  });

  it("planes válidos y con error en la misma compañía es «listo» solo con los válidos", () => {
    const [tarjeta] = tarjetas(ok(fallado("sin respuesta del proveedor"), plan({ cobertura: "Terceros completo" })));
    expect(tarjeta.estado).toBe("listo");
    expect(tarjeta.planes).toEqual([{ clave: `${MERCANTIL}:1`, cobertura: "Terceros completo", prima: 21480, moneda: "ARS" }]);
  });

  it("«sin respuesta del proveedor» es «sin_respuesta»", () => {
    expect(tarjetas(ok(fallado("sin respuesta del proveedor")))).toEqual([sinPlanes("sin_respuesta")]);
  });

  it.each([
    "ramo no soportado por el proveedor",
    "vehículo no encontrado",
    "falta el código postal",
    "falta la localidad",
    "localidad no encontrada",
  ])("«%s» es «no_cotiza» con ese texto como motivo", (error) => {
    expect(tarjetas(ok(fallado(error)))).toEqual([sinPlanes("no_cotiza", error)]);
  });

  it.each(["proveedor no disponible", "No disponible", "aborted", "un error que el front no conoce"])(
    "«%s» es «no_disponible»",
    (error) => {
      expect(tarjetas(ok(fallado(error)))).toEqual([sinPlanes("no_disponible")]);
    },
  );

  it("un plan estimado sin error es «no_disponible» y no se puede marcar (SUP-6, RN-14)", () => {
    const resultado = ok(plan({ estimado: true }));
    expect(tarjetas(resultado)).toEqual([sinPlanes("no_disponible")]);
    expect(planesElegidos(resultado, [`${MERCANTIL}:0`])).toEqual([]);
  });

  it("un plan con prima 0 sin error es «no_disponible» y no se puede marcar (RN-5)", () => {
    const resultado = ok(plan({ prima: 0 }));
    expect(tarjetas(resultado)).toEqual([sinPlanes("no_disponible")]);
    expect(planesElegidos(resultado, [`${MERCANTIL}:0`])).toEqual([]);
  });

  it("sin planes válidos, «sin respuesta» gana a «no cotiza» y «no cotiza» gana a «no disponible»", () => {
    expect(tarjetas(ok(fallado("vehículo no encontrado"), fallado("sin respuesta del proveedor")))).toEqual([sinPlanes("sin_respuesta")]);
    expect(tarjetas(ok(fallado("proveedor no disponible"), fallado("falta la localidad")))).toEqual([
      sinPlanes("no_cotiza", "falta la localidad"),
    ]);
  });
});

describe("vistaDeComparacion: la consulta entera", () => {
  it("dos compañías son dos tarjetas en el orden en que aparecen por primera vez", () => {
    const resultado = ok(
      plan({ proveedorId: "prov_zurich" }),
      plan(),
      fallado("No disponible", { proveedorId: "prov_zurich" }),
    );
    const vista = vistaDeComparacion(resultado);
    expect(vista).toEqual({
      tipo: "comparacion",
      ningunaCotiza: false,
      tarjetas: [
        {
          proveedorId: "prov_zurich",
          nombre: "prov_zurich",
          estado: "listo",
          planes: [{ clave: "prov_zurich:0", cobertura: "Responsabilidad civil", prima: 21480, moneda: "ARS" }],
        },
        {
          proveedorId: MERCANTIL,
          nombre: "Mercantil Andina",
          estado: "listo",
          planes: [{ clave: `${MERCANTIL}:1`, cobertura: "Responsabilidad civil", prima: 21480, moneda: "ARS" }],
        },
      ],
    });
  });

  it("una lista vacía pone las compañías consultadas en «no_disponible» y ninguna cotiza", () => {
    expect(vistaDeComparacion(ok())).toEqual({ tipo: "comparacion", tarjetas: [sinPlanes("no_disponible"), sinPlanes("no_disponible", undefined, SANCOR, "Sancor Seguros")], ningunaCotiza: true });
  });

  it("un timeout pone las compañías consultadas en «sin_respuesta» y ninguna cotiza (SUP-13)", () => {
    expect(vistaDeComparacion({ tipo: "timeout" })).toEqual({
      tipo: "comparacion",
      tarjetas: [sinPlanes("sin_respuesta"), sinPlanes("sin_respuesta", undefined, SANCOR, "Sancor Seguros")],
      ningunaCotiza: true,
    });
  });

  it("sin conexión pone las compañías consultadas en «no_disponible» y ninguna cotiza (PA-4)", () => {
    expect(vistaDeComparacion({ tipo: "sin_conexion" })).toEqual({
      tipo: "comparacion",
      tarjetas: [sinPlanes("no_disponible"), sinPlanes("no_disponible", undefined, SANCOR, "Sancor Seguros")],
      ningunaCotiza: true,
    });
  });

  it("un error del hub pone las compañías consultadas en «no_disponible» y ninguna cotiza (PA-4)", () => {
    expect(vistaDeComparacion({ tipo: "error_hub", status: 502 })).toEqual({
      tipo: "comparacion",
      tarjetas: [sinPlanes("no_disponible"), sinPlanes("no_disponible", undefined, SANCOR, "Sancor Seguros")],
      ningunaCotiza: true,
    });
  });

  it("ninguna cotiza cuando todas las compañías respondieron sin un plan «listo»", () => {
    const vista = vistaDeComparacion(ok(fallado("vehículo no encontrado"), fallado("No disponible", { proveedorId: "prov_zurich" })));
    expect(vista).toMatchObject({ tipo: "comparacion", ningunaCotiza: true });
  });

  it("con una sola compañía «listo» entre varias fallidas, sí hay comparación (RN-3)", () => {
    const vista = vistaDeComparacion(ok(fallado("No disponible", { proveedorId: "prov_zurich" }), plan()));
    expect(vista).toMatchObject({ tipo: "comparacion", ningunaCotiza: false });
  });
});

describe("planesElegidos y destacada", () => {
  // Tres planes de Mercantil y uno de Zurich. Las claves salen de la posición en la respuesta.
  const resultado = ok(
    plan({ cobertura: "A", prima: 30000 }),
    plan({ cobertura: "B", prima: 20000 }),
    fallado("No disponible", { proveedorId: "prov_zurich" }),
    plan({ proveedorId: "prov_zurich", cobertura: "C", prima: 20000 }),
  );

  it("devuelve los marcados con su compañía, en el orden de la respuesta y no en el de la marca", () => {
    expect(planesElegidos(resultado, ["prov_zurich:3", `${MERCANTIL}:0`])).toEqual([
      { clave: `${MERCANTIL}:0`, cobertura: "A", prima: 30000, moneda: "ARS", proveedorId: MERCANTIL, compania: "Mercantil Andina" },
      { clave: "prov_zurich:3", cobertura: "C", prima: 20000, moneda: "ARS", proveedorId: "prov_zurich", compania: "prov_zurich" },
    ]);
  });

  it("la destacada es la de menor prima entre las marcadas (RN-8)", () => {
    expect(destacada(resultado, [`${MERCANTIL}:0`, "prov_zurich:3"])).toBe("prov_zurich:3");
  });

  it("con empate de prima gana la primera de la respuesta (CA-6)", () => {
    expect(destacada(resultado, ["prov_zurich:3", `${MERCANTIL}:1`])).toBe(`${MERCANTIL}:1`);
  });

  it("compara las primas redondeadas a 2 decimales: 10.004 y 10.001 empatan y gana la primera", () => {
    const r: ResultadoHub = {
      tipo: "ok",
      planes: [plan({ cobertura: "A", prima: 10.004 }), plan({ cobertura: "B", prima: 10.001 })],
    };
    expect(destacada(r, [`${MERCANTIL}:0`, `${MERCANTIL}:1`])).toBe(`${MERCANTIL}:0`);
  });

  it("la mitad sube, como la base: 1.005 pasa a 1.01 y le gana a 1.004", () => {
    const r: ResultadoHub = {
      tipo: "ok",
      planes: [plan({ cobertura: "A", prima: 1.005 }), plan({ cobertura: "B", prima: 1.004 })],
    };
    expect(destacada(r, [`${MERCANTIL}:0`, `${MERCANTIL}:1`])).toBe(`${MERCANTIL}:1`);
  });

  it("con un solo plan marcado, ese es la destacada", () => {
    expect(destacada(resultado, [`${MERCANTIL}:0`])).toBe(`${MERCANTIL}:0`);
  });

  it("sin planes marcados no hay destacada ni elegidos", () => {
    expect(destacada(resultado, [])).toBeNull();
    expect(destacada(resultado)).toBeNull();
    expect(planesElegidos(resultado, [])).toEqual([]);
  });

  it("una clave que no es de un plan «listo» se ignora", () => {
    // `prov_zurich:2` es el plan con error y `prov_zurich:9` no existe.
    expect(planesElegidos(resultado, ["prov_zurich:2", "prov_zurich:9", `${MERCANTIL}:1`]).map((p) => p.clave)).toEqual([`${MERCANTIL}:1`]);
    expect(destacada(resultado, ["prov_zurich:2", "prov_zurich:9"])).toBeNull();
  });

  it("sin resultado o con una falla de la consulta entera no hay nada elegido", () => {
    expect(planesElegidos(undefined, [`${MERCANTIL}:0`])).toEqual([]);
    expect(destacada({ tipo: "timeout" }, [`${MERCANTIL}:0`])).toBeNull();
  });
});

describe("vigencia de las cotizaciones (SUP-2)", () => {
  const CONSULTADA = Date.UTC(2026, 11, 12, 10, 0, 0);
  const minutos = (m: number, s = 0) => CONSULTADA + (m * 60 + s) * 1000;

  it("dura 30 minutos", () => {
    expect(VIGENCIA_COTIZACION_MS).toBe(30 * 60 * 1000);
  });

  it("a los 29:59 sigue vigente", () => {
    expect(vigente(CONSULTADA, minutos(29, 59))).toBe(true);
  });

  it("a los 30:00 venció", () => {
    expect(vigente(CONSULTADA, minutos(30))).toBe(false);
  });

  describe("alEntrar", () => {
    const resultado = ok(plan());

    it("sin resultado, consulta", () => {
      expect(alEntrar({}, minutos(0))).toBe("consultar");
    });

    it("con resultado vigente, lo muestra sin consultar (CA-10)", () => {
      expect(alEntrar({ resultado, consultadaEn: CONSULTADA }, minutos(29, 59))).toBe("mostrar");
    });

    it("con resultado vencido, avisa que caducó (CA-10)", () => {
      expect(alEntrar({ resultado, consultadaEn: CONSULTADA }, minutos(30))).toBe("caducado");
    });

    it.each<ResultadoHub>([{ tipo: "timeout" }, { tipo: "sin_conexion" }, { tipo: "error_hub", status: 502 }])(
      "con una falla de la consulta entera vigente («$tipo»), consulta de nuevo (SUP-18)",
      (falla) => {
        expect(alEntrar({ resultado: falla, consultadaEn: CONSULTADA }, minutos(1))).toBe("consultar");
      },
    );

    it("con una respuesta del hub vigente en la que ninguna compañía cotiza, la muestra (SUP-18)", () => {
      const ninguna = ok(fallado("No disponible"));
      expect(alEntrar({ resultado: ninguna, consultadaEn: CONSULTADA }, minutos(1))).toBe("mostrar");
    });

    it("con resultado sin momento de consulta, lo trata como vencido", () => {
      expect(alEntrar({ resultado }, minutos(0))).toBe("caducado");
    });
  });
});

describe("ERP-342: Sancor y Mercantil", () => {
  it.each([
    ["compañía no habilitada", "Compañía no habilitada."],
    ["falta el documento del conductor", "Falta el DNI del conductor."],
    ["falta el valor del vehículo", "Falta el valor del vehículo."],
    ["vehículo no encontrado", "Vehículo no encontrado."],
  ])("mantiene Mercantil cuando Sancor informa %s", (error, motivo) => {
    const resultado = ok(plan(), fallado(error, { proveedorId: SANCOR }));
    expect(tarjetas(resultado)[0].estado).toBe("listo");
    expect(tarjetas(resultado)[1]).toEqual(sinPlanes("no_cotiza", motivo, SANCOR, "Sancor Seguros"));
  });

  it("sin convenio, Mercantil y Sancor dan el mismo aviso", () => {
    const resultado = ok(fallado("compañía no habilitada"), fallado("compañía no habilitada", { proveedorId: SANCOR }));
    expect(tarjetas(resultado).map((t) => t.motivo)).toEqual(["Compañía no habilitada.", "Compañía no habilitada."]);
  });

  it("solo pide elegir versión si falta InfoAuto", () => {
    const resultado = ok(fallado("vehículo no encontrado", { proveedorId: SANCOR }));
    expect(vistaDeComparacion(resultado, true)).toMatchObject({
      ningunaCotiza: true, tarjetas: [{ motivo: "Elegí una versión del catálogo." }],
    });
  });
});
