import { describe, expect, it } from "vitest";

import {
  esPatenteValida,
  formatearSumaAsegurada,
  NOMBRE_USO,
  fusionarDecodificado,
  normalizarPatente,
  resolverFormularioVehiculo,
  validarVehiculo,
  type DatosFormularioVehiculo,
  type ValoresFormularioVehiculo,
} from "./vehiculo";

const ANIO_ACTUAL = 2026;

const VALIDOS: DatosFormularioVehiculo = {
  patente: "AA111AA",
  marca: "Toyota",
  modelo: "Corolla",
  anio: "2020",
  codigoPostal: "1425",
  localidad: "Tandil",
  sumaAsegurada: "1500000",
};

function validar(cambios: Partial<DatosFormularioVehiculo>) {
  return validarVehiculo({ ...VALIDOS, ...cambios }, ANIO_ACTUAL);
}

describe("patente (CA-2)", () => {
  it("normaliza con recorte y mayúsculas", () => {
    expect(normalizarPatente("  aa111aa ")).toBe("AA111AA");
  });

  it.each(["AAA111", "AA111AA", "aa111aa", "  AA111AA  "])("acepta %j", (patente) => {
    expect(esPatenteValida(patente)).toBe(true);
    expect(validar({ patente }).patente).toBeUndefined();
  });

  it.each(["AA 111 AA", "AAA-111", "AB12C", "", "AAAA111", "111AAA"])("rechaza %j", (patente) => {
    expect(esPatenteValida(patente)).toBe(false);
    expect(validar({ patente }).patente).toBe("La patente no tiene un formato válido");
  });
});

describe("año (CA-5)", () => {
  it.each(["1980", "2026", "2027"])("acepta %s con año actual 2026", (anio) => {
    expect(validar({ anio }).anio).toBeUndefined();
  });

  it.each(["1979", "2028", "202", "20200", "", "abcd", "20.2"])("rechaza %j", (anio) => {
    expect(validar({ anio }).anio).toBe("Ingresá un año de 4 números entre 1980 y 2027");
  });

  it("el tope sigue al año actual que recibe", () => {
    expect(validarVehiculo({ ...VALIDOS, anio: "2028" }, 2027).anio).toBeUndefined();
  });
});

describe("código postal (CA-6)", () => {
  it("acepta 4 números", () => {
    expect(validar({ codigoPostal: "1425" }).codigoPostal).toBeUndefined();
  });

  it.each(["123", "12345", "", "14a5"])("rechaza %j", (codigoPostal) => {
    expect(validar({ codigoPostal }).codigoPostal).toBe("El código postal debe tener 4 números");
  });
});

describe("localidad (ERP-329)", () => {
  it("acepta un nombre", () => {
    expect(validar({ localidad: "Bahía Blanca" }).localidad).toBeUndefined();
  });

  it.each(["", "   "])("rechaza %j como obligatoria", (localidad) => {
    expect(validar({ localidad }).localidad).toBe("Campo obligatorio");
  });
});

describe("suma asegurada (ERP-333, PA-3)", () => {
  it.each(["", "50000", "100000", "1500000", "mucho"])("no valida ni bloquea %j", (sumaAsegurada) => {
    expect(validar({ sumaAsegurada }).sumaAsegurada).toBeUndefined();
  });
});

describe("marca, modelo y versión del catálogo (CA-10)", () => {
  it("sin versión del catálogo, marca y modelo son obligatorias", () => {
    const errores = validar({ marca: "  ", modelo: "" });
    expect(errores.marca).toBe("Campo obligatorio");
    expect(errores.modelo).toBe("Campo obligatorio");
  });

  it("con versión nula exige elegir un vehículo de la lista y no pide marca ni modelo", () => {
    const errores = validar({ version: null, marca: "", modelo: "" });
    expect(errores).toEqual({ vehiculo: "Elegí un vehículo de la lista" });
  });

  it.each([
    { infoauto: 0, nombre: "GOL TREND" },
    { infoauto: -5, nombre: "GOL TREND" },
    { infoauto: 12345, nombre: "   " },
  ])("rechaza una versión inválida %j", (version) => {
    expect(validar({ version, marca: "", modelo: "" })).toEqual({ vehiculo: "Elegí un vehículo de la lista" });
  });

  it("con versión válida no exige marca ni modelo", () => {
    const errores = validar({ version: { infoauto: 12345, nombre: "VOLKSWAGEN GOL TREND 1.6" }, marca: "", modelo: "" });
    expect(errores).toEqual({});
  });
});

describe("validarVehiculo (CA-8)", () => {
  it("con todo válido no devuelve errores", () => {
    expect(validar({})).toEqual({});
  });

  it("con todos los campos inválidos devuelve un mensaje por campo", () => {
    const errores = validarVehiculo(
      { patente: "AB12C", marca: "", modelo: "", anio: "1979", codigoPostal: "123", localidad: "", sumaAsegurada: "" },
      ANIO_ACTUAL,
    );
    expect(Object.keys(errores).sort()).toEqual(["anio", "codigoPostal", "localidad", "marca", "modelo", "patente"]);
  });
});

describe("resolverFormularioVehiculo (CA-8, CA-9, CA-13)", () => {
  const VALORES: ValoresFormularioVehiculo = {
    marca: "  Chevrolet ",
    modelo: "Onix 1.2 LT",
    anio: " 2021",
    codigoPostal: "1425",
    localidad: "  Tandil ",
    sumaAsegurada: "1500000",
    uso: "particular",
    gnc: false,
    ceroKm: false,
  };

  it("con todo válido arma el vehículo con la patente normalizada y los números ya convertidos", () => {
    expect(resolverFormularioVehiculo("aa111aa", VALORES, ANIO_ACTUAL)).toEqual({
      tipo: "valido",
      vehiculo: {
        patente: "AA111AA",
        marca: "Chevrolet",
        modelo: "Onix 1.2 LT",
        anio: 2021,
        codigoPostal: "1425",
        localidad: "Tandil",
        uso: "particular",
        gnc: false,
        ceroKm: false,
        sumaAsegurada: 1500000,
      },
    });
  });

  it("conserva uso comercial, GNC y 0 km", () => {
    const r = resolverFormularioVehiculo("AAA111", { ...VALORES, uso: "comercial", gnc: true, ceroKm: true }, ANIO_ACTUAL);
    expect(r.tipo === "valido" && r.vehiculo).toMatchObject({ uso: "comercial", gnc: true, ceroKm: true });
  });

  it("con versión del catálogo resuelve infoauto y nombre y omite marca, modelo y suma vacía", () => {
    const r = resolverFormularioVehiculo(
      "aa111aa",
      {
        ...VALORES,
        version: { infoauto: 180234, nombre: "  VOLKSWAGEN GOL TREND 1.6  " },
        marca: "",
        modelo: "",
        sumaAsegurada: "",
      },
      ANIO_ACTUAL,
    );
    expect(r).toEqual({
      tipo: "valido",
      vehiculo: {
        patente: "AA111AA",
        infoauto: 180234,
        nombre: "VOLKSWAGEN GOL TREND 1.6",
        anio: 2021,
        codigoPostal: "1425",
        localidad: "Tandil",
        uso: "particular",
        gnc: false,
        ceroKm: false,
      },
    });
    expect(r.tipo === "valido" && "sumaAsegurada" in r.vehiculo).toBe(false);
    expect(r.tipo === "valido" && "marca" in r.vehiculo).toBe(false);
    expect(r.tipo === "valido" && "modelo" in r.vehiculo).toBe(false);
  });

  it("omite sumaAsegurada cuando llega vacía", () => {
    const r = resolverFormularioVehiculo("AAA111", { ...VALORES, sumaAsegurada: "" }, ANIO_ACTUAL);
    expect(r.tipo).toBe("valido");
    expect(r.tipo === "valido" && "sumaAsegurada" in r.vehiculo).toBe(false);
  });

  it("con varios campos inválidos devuelve todos los errores a la vez y no arma el vehículo", () => {
    const r = resolverFormularioVehiculo(
      "AAA111",
      { ...VALORES, marca: "", modelo: "", anio: "1975", codigoPostal: "123", localidad: "", sumaAsegurada: "50000" },
      ANIO_ACTUAL,
    );
    expect(r.tipo).toBe("invalido");
    expect(r.tipo === "invalido" && Object.keys(r.errores).sort()).toEqual(["anio", "codigoPostal", "localidad", "marca", "modelo"]);
  });

  it("con el decodificador sin datos, marca, modelo y año vacíos se marcan sin otro error", () => {
    const r = resolverFormularioVehiculo("AAA111", { ...VALORES, marca: "", modelo: "", anio: "" }, ANIO_ACTUAL);
    expect(r.tipo === "invalido" && Object.keys(r.errores).sort()).toEqual(["anio", "marca", "modelo"]);
  });
});

describe("fusionarDecodificado (CA-12, SUP-2)", () => {
  const NUEVO = { marca: "Fiat", modelo: "Cronos 1.3", anio: 2023 };
  // El PAS corrigió a mano marca, modelo y año, y cargó el resto.
  const CORREGIDOS: ValoresFormularioVehiculo = {
    marca: "Chevrolet Argentina",
    modelo: "Onix Plus",
    anio: "2022",
    codigoPostal: "1425",
    localidad: "Tandil",
    sumaAsegurada: "1500000",
    uso: "comercial",
    gnc: true,
    ceroKm: true,
  };

  describe("cambió la patente y la nueva decodifica", () => {
    it("pisa marca, modelo y año con lo decodificado, aunque el PAS los haya corregido", () => {
      expect(fusionarDecodificado(CORREGIDOS, NUEVO, true)).toMatchObject({ marca: "Fiat", modelo: "Cronos 1.3", anio: "2023" });
    });

    it("completa los campos que estaban vacíos", () => {
      const vacios = { ...CORREGIDOS, marca: "", modelo: "", anio: "" };
      expect(fusionarDecodificado(vacios, NUEVO, true)).toMatchObject({ marca: "Fiat", modelo: "Cronos 1.3", anio: "2023" });
    });

    it("conserva siempre código postal, localidad, uso, GNC, 0 km y suma", () => {
      expect(fusionarDecodificado(CORREGIDOS, NUEVO, true)).toMatchObject({
        codigoPostal: "1425",
        localidad: "Tandil",
        sumaAsegurada: "1500000",
        uso: "comercial",
        gnc: true,
        ceroKm: true,
      });
    });

    it("limpia la versión elegida y la suma, y precarga el texto de búsqueda en modo buscador", () => {
      const conVersion: ValoresFormularioVehiculo = {
        ...CORREGIDOS,
        version: { infoauto: 180234, nombre: "CHEVROLET ONIX PLUS" },
        textoBusqueda: "CHEVROLET ONIX PLUS",
      };
      const fusionado = fusionarDecodificado(conVersion, NUEVO, true);
      expect(fusionado).toMatchObject({
        version: null,
        sumaAsegurada: "",
        textoBusqueda: "Fiat Cronos 1.3",
        anio: "2023",
      });
    });
  });

  describe("cambió la patente y la nueva no decodifica", () => {
    it("no pisa ningún campo", () => {
      expect(fusionarDecodificado(CORREGIDOS, null, true)).toEqual(CORREGIDOS);
    });
  });

  describe("el PAS confirmó la misma patente", () => {
    it("conserva marca, modelo y año que ya había corregido", () => {
      expect(fusionarDecodificado(CORREGIDOS, NUEVO, false)).toEqual(CORREGIDOS);
    });

    it("sin decodificar tampoco toca nada", () => {
      expect(fusionarDecodificado(CORREGIDOS, null, false)).toEqual(CORREGIDOS);
    });
  });

  it("no modifica el objeto recibido", () => {
    const copia = { ...CORREGIDOS };
    fusionarDecodificado(CORREGIDOS, NUEVO, true);
    expect(CORREGIDOS).toEqual(copia);
  });
});

describe("formatearSumaAsegurada y NOMBRE_USO (pantalla provisoria)", () => {
  it("separa los miles con punto y antepone «$ »", () => {
    expect(formatearSumaAsegurada(18400000)).toBe("$ 18.400.000");
    expect(formatearSumaAsegurada(1500000)).toBe("$ 1.500.000");
    expect(formatearSumaAsegurada(100000)).toBe("$ 100.000");
  });

  it("no agrega separador a números chicos", () => {
    expect(formatearSumaAsegurada(999)).toBe("$ 999");
  });

  it("nombra los dos usos como los muestra el formulario", () => {
    expect(NOMBRE_USO).toEqual({ particular: "Particular", comercial: "Comercial" });
  });
});
