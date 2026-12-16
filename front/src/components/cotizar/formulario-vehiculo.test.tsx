import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/cotizar/vehiculo",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import { VistaFormularioVehiculo, valoresIniciales } from "./formulario-vehiculo";

const nada = () => {};
const ONIX = { marca: "Chevrolet", modelo: "Onix 1.2 LT", anio: 2021 };

const vista = (cambios: Partial<Parameters<typeof VistaFormularioVehiculo>[0]> = {}) =>
  renderToStaticMarkup(
    <VistaFormularioVehiculo
      ramo="Automotor"
      patente="AB123CD"
      valores={valoresIniciales(null)}
      errores={{}}
      enviando={false}
      anioActual={2026}
      onCambiar={nada}
      onElegirVersion={nada}
      onCambiarVehiculo={nada}
      onCalcular={nada}
      onEditarPatente={nada}
      onVolver={nada}
      {...cambios}
    />,
  );

describe("valoresIniciales (CA-3, CA-4, CA-13)", () => {
  it("precarga textoBusqueda, marca, modelo y año decodificados, sin versión elegida", () => {
    expect(valoresIniciales(ONIX)).toMatchObject({
      version: null,
      textoBusqueda: "Chevrolet Onix 1.2 LT",
      marca: "Chevrolet",
      modelo: "Onix 1.2 LT",
      anio: "2021",
    });
  });

  it("sin decodificar deja vacíos y version en null", () => {
    expect(valoresIniciales(null)).toMatchObject({
      version: null,
      textoBusqueda: "",
      marca: "",
      modelo: "",
      anio: "",
    });
  });

  it("uso particular y GNC y 0 km apagados por defecto", () => {
    expect(valoresIniciales(null)).toMatchObject({ uso: "particular", gnc: false, ceroKm: false });
  });
});

describe("VistaFormularioVehiculo (CA-5 a CA-9, ERP-333)", () => {
  it("muestra título, ramo, patente, campos en el orden de Figma y los botones", () => {
    const h = vista();
    for (const t of [
      "Cargá el vehículo",
      "Automotor",
      "AB123CD",
      "Año",
      "Código postal",
      "Vehículo",
      "Localidad",
      "Uso",
      "Suma asegurada (referencia)",
      "—",
      "GNC",
      "0 km",
      "Calcular cotización",
      "Volver",
    ]) {
      expect(h).toContain(t);
    }
    expect(h.indexOf("Patente")).toBeLessThan(h.indexOf("Año"));
    expect(h.indexOf("Año")).toBeLessThan(h.indexOf("Código postal"));
    expect(h.indexOf("Código postal")).toBeLessThan(h.indexOf("Vehículo"));
    expect(h.indexOf("Vehículo")).toBeLessThan(h.indexOf("Localidad"));
    expect(h.indexOf("Localidad")).toBeLessThan(h.indexOf("Uso"));
    expect(h.indexOf("Uso")).toBeLessThan(h.indexOf("Suma asegurada (referencia)"));
    expect(h).not.toContain('name="marca"');
    expect(h).not.toContain('name="modelo"');
    expect(h).not.toContain('name="sumaAsegurada"');
  });

  it("muestra la patente con el enlace «Cambiar patente» (CA-12)", () => {
    const h = vista();
    expect(h).toContain("AB123CD");
    expect(h).toMatch(/<button[^>]*type="button"[^>]*>Cambiar patente<\/button>/);
  });

  it("enviando: «Cambiar patente» queda deshabilitado", () => {
    expect(vista({ enviando: true })).toMatch(/<button[^>]*disabled=""[^>]*>Cambiar patente<\/button>/);
  });

  it("deja un solo «Volver»", () => {
    expect(vista().match(/Volver/g)).toHaveLength(1);
  });

  it("uso ofrece Particular y Comercial, con Particular elegido", () => {
    const h = vista();
    expect(h).toContain("Comercial");
    expect(h).toMatch(/<option value="particular" selected=""/);
  });

  it("muestra «Localidad» después de «Vehículo» y antes de «Uso», vacío y con tope de 100 caracteres", () => {
    const h = vista();
    const input = h.match(/<input[^>]*name="localidad"[^>]*>/)?.[0] ?? "";
    expect(input).toContain('placeholder="Ej: Tandil"');
    expect(input).toContain('maxLength="100"');
    expect(input).not.toMatch(/value="[^"]/);
  });

  it("sin año válido deshabilita el buscador con «Primero ingresá el año» y sin error", () => {
    const h = vista();
    const input = h.match(/<input[^>]*name="vehiculo"[^>]*>/)?.[0] ?? "";
    expect(h).not.toContain("aria-invalid");
    expect(input).toContain('disabled=""');
    expect(h).toContain("Primero ingresá el año");
  });

  it("precarga lo decodificado en año y en el buscador habilitado", () => {
    const h = vista({ valores: valoresIniciales(ONIX) });
    const input = h.match(/<input[^>]*name="vehiculo"[^>]*>/)?.[0] ?? "";
    expect(h).toContain('value="2021"');
    expect(h).toContain('value="Chevrolet Onix 1.2 LT"');
    expect(input).not.toContain('disabled=""');
    expect(h).not.toContain("Primero ingresá el año");
    expect(h).not.toContain("Escribí al menos 2 letras");
  });

  it("con año válido y buscador vacío muestra la ayuda «Escribí al menos 2 letras»", () => {
    const h = vista({ valores: { ...valoresIniciales(null), anio: "2021" } });
    expect(h).toContain("Escribí al menos 2 letras");
  });

  it("con versión elegida y suma de referencia muestra ambos en solo lectura", () => {
    const h = vista({
      valores: {
        ...valoresIniciales(ONIX),
        version: { infoauto: 170499, nombre: "CHEVROLET ONIX 1.2 LT" },
        sumaAsegurada: "1500000",
      },
    });
    expect(h).toContain("CHEVROLET ONIX 1.2 LT");
    expect(h).toContain("Año 2021");
    expect(h).toContain("Cambiar vehículo");
    expect(h).toContain("$ 1.500.000");
  });

  it("marca todos los errores a la vez con su mensaje", () => {
    const h = vista({
      valores: { ...valoresIniciales(null), anio: "1975", codigoPostal: "123", localidad: "" },
      errores: {
        vehiculo: "Elegí un vehículo de la lista",
        anio: "Ingresá un año de 4 números entre 1980 y 2027",
        codigoPostal: "El código postal debe tener 4 números",
        localidad: "Campo obligatorio",
      },
    });
    expect(h.match(/aria-invalid="true"/g)).toHaveLength(4);
    for (const m of [
      "Elegí un vehículo de la lista",
      "Ingresá un año de 4 números entre 1980 y 2027",
      "El código postal debe tener 4 números",
      "Campo obligatorio",
    ]) {
      expect(h).toContain(m);
    }
  });

  it("enviando: deshabilita «Calcular cotización»", () => {
    expect(vista({ enviando: true })).toMatch(/<button[^>]*disabled=""[^>]*>Calcular cotización<\/button>/);
  });

  it("suma asegurada (referencia): muestra cargando, valor o no disponible sin bloquear «Calcular cotización» (CA-9)", () => {
    const cargando = vista({ estadoValor: { tipo: "cargando" } });
    expect(cargando).toContain("Cargando…");
    expect(cargando).not.toMatch(/<button[^>]*disabled=""[^>]*>Calcular cotización<\/button>/);

    const conValor = vista({ estadoValor: { tipo: "valor", monto: 7524000 } });
    expect(conValor).toContain("$ 7.524.000");
    expect(conValor).toContain("text-slate");
    expect(conValor).not.toMatch(/<button[^>]*disabled=""[^>]*>Calcular cotización<\/button>/);

    const noDisponible = vista({ estadoValor: { tipo: "no_disponible" } });
    expect(noDisponible).toContain("No disponible");
    expect(noDisponible).not.toMatch(/<button[^>]*disabled=""[^>]*>Calcular cotización<\/button>/);

    const sinVehiculo = vista({ estadoValor: { tipo: "sin_vehiculo" } });
    expect(sinVehiculo).toContain("—");
  });
});
