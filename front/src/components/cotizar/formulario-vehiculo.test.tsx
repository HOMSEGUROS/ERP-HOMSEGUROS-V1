import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/cotizar/vehiculo",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import { VistaFormularioVehiculo, valoresIniciales } from "./formulario-vehiculo";

const nada = () => {};
// Lo que escribió el PAS, no algo que salga de la patente (ERP-334).
const CON_ONIX = {
  ...valoresIniciales(),
  textoBusqueda: "Chevrolet Onix 1.2 LT",
  marca: "Chevrolet",
  modelo: "Onix 1.2 LT",
  anio: "2021",
};

const vista = (cambios: Partial<Parameters<typeof VistaFormularioVehiculo>[0]> = {}) =>
  renderToStaticMarkup(
    <VistaFormularioVehiculo
      ramo="Automotor"
      valores={{ ...valoresIniciales(), patente: "AB123CD" }}
      errores={{}}
      enviando={false}
      anioActual={2026}
      onCambiar={nada}
      onElegirVersion={nada}
      onCambiarVehiculo={nada}
      onCalcular={nada}
      onVolver={nada}
      {...cambios}
    />,
  );

describe("valoresIniciales (CA-1, CA-13)", () => {
  it("arranca todo vacío, con la patente vacía y sin versión elegida", () => {
    expect(valoresIniciales()).toMatchObject({
      patente: "",
      version: null,
      textoBusqueda: "",
      marca: "",
      modelo: "",
      anio: "",
      codigoPostal: "",
      localidad: "",
    });
  });

  it("uso particular y GNC y 0 km apagados por defecto", () => {
    expect(valoresIniciales()).toMatchObject({ uso: "particular", gnc: false, ceroKm: false });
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
    expect(h).not.toContain("Continuar");
    expect(h).not.toContain('name="marca"');
    expect(h).not.toContain('name="modelo"');
    expect(h).not.toContain('name="sumaAsegurada"');
  });

  it("el orden de los campos es el de la spec: vehículo arriba, código postal y localidad abajo (CA-12)", () => {
    const h = vista();
    const orden = [
      'name="patente"',
      'name="anio"',
      'name="vehiculo"',
      'name="uso"',
      "Suma asegurada (referencia)",
      'name="gnc"',
      'name="ceroKm"',
      'name="codigoPostal"',
      'name="localidad"',
      "Calcular cotización",
    ].map((marca) => h.indexOf(marca));
    expect(orden.every((i) => i >= 0)).toBe(true);
    expect(orden).toEqual([...orden].sort((a, b) => a - b));
  });

  it("la patente es un campo editable con su etiqueta, su ayuda y el valor escrito (CA-2, CA-3)", () => {
    const h = vista();
    const input = h.match(/<input[^>]*name="patente"[^>]*>/)?.[0] ?? "";
    expect(h).toContain("Patente");
    expect(input).toContain('placeholder="AAA111 o AA111AA"');
    expect(input).toContain('autoCapitalize="characters"');
    expect(input).toContain('value="AB123CD"');
    expect(input).not.toContain('disabled=""');
    expect(h).not.toContain("Cambiar patente");
  });

  it("patente inválida: marca el campo, muestra el mensaje y conserva lo escrito (CA-4)", () => {
    const h = vista({
      valores: { ...valoresIniciales(), patente: "AB12C" },
      errores: { patente: "La patente no tiene un formato válido" },
    });
    expect(h).toContain("La patente no tiene un formato válido");
    expect(h.match(/<input[^>]*name="patente"[^>]*>/)?.[0]).toContain('aria-invalid="true"');
    expect(h).toContain('value="AB12C"');
  });

  it("enviando: el campo de patente queda deshabilitado", () => {
    expect(vista({ enviando: true }).match(/<input[^>]*name="patente"[^>]*>/)?.[0]).toContain('disabled=""');
  });

  it("deja un solo «Volver»", () => {
    expect(vista().match(/Volver/g)).toHaveLength(1);
  });

  it("uso ofrece Particular y Comercial, con Particular elegido", () => {
    const h = vista();
    expect(h).toContain("Comercial");
    expect(h).toMatch(/<option value="particular" selected=""/);
  });

  it("«Localidad» arranca vacía y con tope de 100 caracteres", () => {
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

  it("con año y texto cargados muestra el año y el buscador habilitado", () => {
    const h = vista({ valores: CON_ONIX });
    const input = h.match(/<input[^>]*name="vehiculo"[^>]*>/)?.[0] ?? "";
    expect(h).toContain('value="2021"');
    expect(h).toContain('value="Chevrolet Onix 1.2 LT"');
    expect(input).not.toContain('disabled=""');
    expect(h).not.toContain("Primero ingresá el año");
    expect(h).not.toContain("Escribí al menos 2 letras");
  });

  it("con año válido y buscador vacío muestra la ayuda «Escribí al menos 2 letras»", () => {
    const h = vista({ valores: { ...valoresIniciales(), anio: "2021" } });
    expect(h).toContain("Escribí al menos 2 letras");
  });

  it("con versión elegida y suma de referencia muestra ambos en solo lectura", () => {
    const h = vista({
      valores: {
        ...CON_ONIX,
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
      valores: { ...valoresIniciales(), patente: "AB12C", anio: "1975", codigoPostal: "123", localidad: "" },
      errores: {
        patente: "La patente no tiene un formato válido",
        vehiculo: "Elegí un vehículo de la lista",
        anio: "Ingresá un año de 4 números entre 1980 y 2027",
        codigoPostal: "El código postal debe tener 4 números",
        localidad: "Campo obligatorio",
      },
    });
    expect(h.match(/aria-invalid="true"/g)).toHaveLength(5);
    for (const m of [
      "La patente no tiene un formato válido",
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
