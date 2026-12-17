import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/cotizar/vehiculo",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import type { ClienteCotizacion } from "../../lib/cotizar/estado";
import type { ValoresFormularioVehiculo, VehiculoCotizacion } from "../../lib/cotizar/vehiculo";
import {
  aplicarCambioValor,
  CargarVehiculo,
  ERROR_PATENTE,
  estadoValorInicial,
  VistaCargarVehiculo,
} from "./cargar-vehiculo";
import { CotizacionProvider } from "./cotizacion-provider";

const CLIENTE: ClienteCotizacion = { id: "c1", nombre: "Andrés Molina", tipoDocumento: "DNI", numeroDocumento: "30123456" };
const nada = () => {};

const vista = (cambios: Partial<Parameters<typeof VistaCargarVehiculo>[0]> = {}) =>
  renderToStaticMarkup(
    <VistaCargarVehiculo
      ramo="Automotor"
      patente=""
      decodificando={false}
      onCambiarPatente={nada}
      onContinuar={nada}
      onVolver={nada}
      {...cambios}
    />,
  );

describe("VistaCargarVehiculo, etapa de patente (CA-2)", () => {
  it("título, ramo, campo con su ayuda y los dos botones", () => {
    const h = vista();
    for (const t of ["Cargá el vehículo", "Ramo", "Automotor", "Patente", "Continuar", "Volver"]) expect(h).toContain(t);
    expect(h).toContain('placeholder="AAA111 o AA111AA"');
  });

  it("deja un solo «Volver», el de abajo (decisión de diseño)", () => {
    expect(vista().match(/Volver/g)).toHaveLength(1);
  });

  it("patente inválida: marca el campo, muestra el mensaje y conserva lo escrito", () => {
    const h = vista({ patente: "AB12C", error: ERROR_PATENTE });
    expect(h).toContain("La patente no tiene un formato válido");
    expect(h).toContain('aria-invalid="true"');
    expect(h).toContain('value="AB12C"');
  });

  it("sin error no marca el campo", () => {
    expect(vista({ patente: "AAA111" })).not.toContain("aria-invalid");
  });

  it("decodificando: «Continuar» y el campo quedan deshabilitados, «Volver» no", () => {
    const h = vista({ patente: "AB123CD", decodificando: true });
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Continuar<\/button>/);
    expect(h).toMatch(/<input[^>]*disabled=""/);
    expect(h).not.toMatch(/<button[^>]*disabled=""[^>]*>Volver<\/button>/);
  });

  it("sin decodificar, «Continuar» está habilitado", () => {
    expect(vista()).not.toMatch(/<button[^>]*disabled=""[^>]*>Continuar<\/button>/);
  });
});

describe("CargarVehiculo (CA-1)", () => {
  it("con cliente asociado muestra la etapa de patente", () => {
    const h = renderToStaticMarkup(
      <CotizacionProvider inicial={{ ramo: "automotor", cliente: CLIENTE, vehiculo: null }}>
        <CargarVehiculo />
      </CotizacionProvider>,
    );
    expect(h).toContain("Cargá el vehículo");
    expect(h).toContain("Automotor");
  });

  it("sin cliente no muestra el formulario (la redirección a «Datos del asegurado» la hace el efecto)", () => {
    const h = renderToStaticMarkup(
      <CotizacionProvider inicial={{ ramo: "automotor", cliente: null, vehiculo: null }}>
        <CargarVehiculo />
      </CotizacionProvider>,
    );
    expect(h).toBe("");
  });
});

describe("CargarVehiculo con un vehículo ya cargado (ERP-104 CA-11, RN-11)", () => {
  const VEHICULO: VehiculoCotizacion = {
    patente: "AB123CD",
    infoauto: 170499,
    nombre: "CHEVROLET ONIX PLUS",
    anio: 2022,
    codigoPostal: "1425",
    localidad: "Tandil",
    uso: "comercial",
    gnc: true,
    ceroKm: false,
    sumaAsegurada: 1500000,
  };
  const h = renderToStaticMarkup(
    <CotizacionProvider inicial={{ ramo: "automotor", cliente: CLIENTE, vehiculo: VEHICULO }}>
      <CargarVehiculo />
    </CotizacionProvider>,
  );

  it("arranca en el formulario con la patente confirmada, sin el campo de la etapa 1", () => {
    expect(h).toContain("AB123CD");
    expect(h).toContain("Cambiar patente");
    expect(h).toContain("Calcular cotización");
    expect(h).not.toContain('name="patente"');
  });

  it("muestra la versión elegida, la suma de referencia y los campos del vehículo cargado", () => {
    expect(h).toContain("CHEVROLET ONIX PLUS");
    expect(h).toContain("Año 2022");
    expect(h).toContain("Cambiar vehículo");
    expect(h).toContain("Suma asegurada (referencia)");
    expect(h).toContain("$ 1.500.000");
    for (const [campo, valor] of [
      ["anio", "2022"],
      ["codigoPostal", "1425"],
      ["localidad", "Tandil"],
    ]) {
      expect(h).toMatch(new RegExp(`<input[^>]*name="${campo}"[^>]*value="${valor}"|<input[^>]*value="${valor}"[^>]*name="${campo}"`));
    }
    expect(h).toMatch(/<option value="comercial" selected="">/);
    expect(h).toMatch(/<input[^>]*name="gnc"[^>]*checked=""/);
    expect(h).not.toMatch(/<input[^>]*name="ceroKm"[^>]*checked=""/);
  });

  it("sin vehículo cargado arranca en la patente vacía", () => {
    const vacio = renderToStaticMarkup(
      <CotizacionProvider inicial={{ ramo: "automotor", cliente: CLIENTE, vehiculo: null }}>
        <CargarVehiculo />
      </CotizacionProvider>,
    );
    expect(vacio).toMatch(/<input[^>]*name="patente"[^>]*value=""/);
    expect(vacio).not.toContain("Calcular cotización");
  });
});

describe("aplicarCambioValor (ERP-333 CA-11, RN-5)", () => {
  const BASE: ValoresFormularioVehiculo = {
    version: { infoauto: 170499, nombre: "CHEVROLET ONIX PLUS" },
    textoBusqueda: "CHEVROLET ONIX PLUS",
    marca: "",
    modelo: "",
    anio: "2022",
    codigoPostal: "1425",
    localidad: "Tandil",
    sumaAsegurada: "1500000",
    uso: "particular",
    gnc: false,
    ceroKm: false,
  };

  it("al cambiar el año con versión elegida limpia version y sumaAsegurada", () => {
    const actualizado = aplicarCambioValor(BASE, "anio", "2023");
    expect(actualizado).toMatchObject({ anio: "2023", version: null, sumaAsegurada: "" });
  });

  it("al cambiar otro campo conserva version y sumaAsegurada", () => {
    const actualizado = aplicarCambioValor(BASE, "codigoPostal", "7000");
    expect(actualizado).toMatchObject({
      codigoPostal: "7000",
      version: BASE.version,
      sumaAsegurada: "1500000",
    });
  });
});

describe("estadoValorInicial (ERP-333 CA-9)", () => {
  it("con sumaAsegurada precargada arranca en estado valor", () => {
    const vehiculo: VehiculoCotizacion = {
      patente: "AB123CD",
      infoauto: 170499,
      nombre: "CHEVROLET ONIX PLUS",
      anio: 2022,
      codigoPostal: "1425",
      localidad: "Tandil",
      uso: "particular",
      gnc: false,
      ceroKm: false,
      sumaAsegurada: 7524000,
    };
    expect(estadoValorInicial(vehiculo)).toEqual({ tipo: "valor", monto: 7524000 });
  });

  it("sin vehículo o sin sumaAsegurada arranca en sin_vehiculo", () => {
    expect(estadoValorInicial(null)).toEqual({ tipo: "sin_vehiculo" });
    const sinSuma: VehiculoCotizacion = {
      patente: "AB123CD",
      infoauto: 170499,
      nombre: "CHEVROLET ONIX PLUS",
      anio: 2022,
      codigoPostal: "1425",
      localidad: "Tandil",
      uso: "particular",
      gnc: false,
      ceroKm: false,
    };
    expect(estadoValorInicial(sinSuma)).toEqual({ tipo: "sin_vehiculo" });
    const h = renderToStaticMarkup(
      <CotizacionProvider inicial={{ ramo: "automotor", cliente: CLIENTE, vehiculo: sinSuma }}>
        <CargarVehiculo />
      </CotizacionProvider>,
    );
    expect(h).toContain("—");
    expect(h).not.toMatch(/<button[^>]*disabled=""[^>]*>Calcular cotización<\/button>/);
  });
});
