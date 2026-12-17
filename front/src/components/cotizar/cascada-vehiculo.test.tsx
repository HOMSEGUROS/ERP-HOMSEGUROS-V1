import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { MarcaVehiculo, ResultadoCatalogo, VersionVehiculo } from "../../lib/cotizar/catalogo";
import {
  crearControladorCascada,
  ESTADO_CASCADA_INICIAL,
  VistaCascadaVehiculo,
  type EstadoCascada,
} from "./cascada-vehiculo";

const MARCAS: MarcaVehiculo[] = [
  { codigo: 16, nombre: "FIAT" },
  { codigo: 17, nombre: "CHEVROLET" },
  { codigo: 3, nombre: "ALFA ROMEO" },
];
const MODELOS = ["PALIO", "SIENA"];
const VERSIONES: VersionVehiculo[] = [
  { infoauto: 160123, nombre: "FIAT PALIO 1.4 ELX 5 PTAS." },
  { infoauto: 160124, nombre: "FIAT PALIO 1.4 FIRE 3 PTAS." },
];
const nada = () => {};

function pendiente<T>() {
  let resolver!: (valor: T) => void;
  const promesa = new Promise<T>((r) => {
    resolver = r;
  });
  return { promesa, resolver };
}

function catalogoFalso(
  sobre: Partial<{
    marcas: () => Promise<ResultadoCatalogo<MarcaVehiculo[]>>;
    modelos: (marca: number, anio: number) => Promise<ResultadoCatalogo<string[]>>;
    versiones: (marca: number, anio: number, modelo: string) => Promise<ResultadoCatalogo<VersionVehiculo[]>>;
  }> = {},
) {
  return {
    marcas: vi.fn(sobre.marcas ?? (async () => ({ tipo: "ok" as const, datos: MARCAS }))),
    modelos: vi.fn(sobre.modelos ?? (async () => ({ tipo: "ok" as const, datos: MODELOS }))),
    versiones: vi.fn(sobre.versiones ?? (async () => ({ tipo: "ok" as const, datos: VERSIONES }))),
  };
}

const vista = (cambios: Partial<Parameters<typeof VistaCascadaVehiculo>[0]> = {}) =>
  renderToStaticMarkup(
    <VistaCascadaVehiculo
      anio={2007}
      estado={ESTADO_CASCADA_INICIAL}
      onElegirMarca={nada}
      onElegirModelo={nada}
      onElegirVersion={nada}
      onReintentar={nada}
      onVolverABuscar={nada}
      {...cambios}
    />,
  );

describe("crearControladorCascada (CA-7, CA-8, CA-11)", () => {
  it("carga marcas, modelos y versiones en secuencia preservando el orden", async () => {
    const estados: EstadoCascada[] = [];
    const catalogo = catalogoFalso();
    const ctrl = crearControladorCascada({ catalogo, onEstado: (e) => estados.push(e) });

    await ctrl.cargarMarcas();
    expect(estados[0]?.marcas).toEqual({ tipo: "cargando" });
    expect(estados.at(-1)?.marcas).toEqual({ tipo: "listo", items: MARCAS });

    await ctrl.elegirMarca(16, 2007);
    expect(catalogo.modelos).toHaveBeenCalledWith(16, 2007);
    expect(estados.at(-1)).toMatchObject({
      marcaElegida: 16,
      modeloElegido: null,
      modelos: { tipo: "listo", items: MODELOS },
      versiones: { tipo: "inactivo" },
    });

    await ctrl.elegirModelo("PALIO", 2007);
    expect(catalogo.versiones).toHaveBeenCalledWith(16, 2007, "PALIO");
    expect(estados.at(-1)).toMatchObject({
      marcaElegida: 16,
      modeloElegido: "PALIO",
      versiones: { tipo: "listo", items: VERSIONES },
    });
  });

  it("permite lista vacía de modelos sin marcar error", async () => {
    const estados: EstadoCascada[] = [];
    const catalogo = catalogoFalso({ modelos: async () => ({ tipo: "ok", datos: [] }) });
    const ctrl = crearControladorCascada({ catalogo, onEstado: (e) => estados.push(e) });

    await ctrl.elegirMarca(3, 2007);
    expect(estados.at(-1)?.modelos).toEqual({ tipo: "listo", items: [] });
  });

  it("descarta respuestas fuera de orden al cambiar de marca o de año rápidamente", async () => {
    const estados: EstadoCascada[] = [];
    const primera = pendiente<ResultadoCatalogo<string[]>>();
    const segunda = pendiente<ResultadoCatalogo<string[]>>();
    const catalogo = catalogoFalso();
    catalogo.modelos.mockReturnValueOnce(primera.promesa).mockReturnValueOnce(segunda.promesa);
    const ctrl = crearControladorCascada({ catalogo, onEstado: (e) => estados.push(e) });

    const p1 = ctrl.elegirMarca(16, 2007);
    const p2 = ctrl.elegirMarca(17, 2007);

    segunda.resolver({ tipo: "ok", datos: ["ONIX"] });
    await p2;
    primera.resolver({ tipo: "ok", datos: ["PALIO"] });
    await p1;

    expect(estados.at(-1)).toMatchObject({
      marcaElegida: 17,
      modelos: { tipo: "listo", items: ["ONIX"] },
    });
  });

  it("al cambiar de marca descarta una consulta de versiones en curso de la marca anterior", async () => {
    const estados: EstadoCascada[] = [];
    const versionesPendientes = pendiente<ResultadoCatalogo<VersionVehiculo[]>>();
    const catalogo = catalogoFalso({ versiones: () => versionesPendientes.promesa });
    const ctrl = crearControladorCascada({ catalogo, onEstado: (e) => estados.push(e) });

    await ctrl.elegirMarca(16, 2007);
    const pVersiones = ctrl.elegirModelo("PALIO", 2007);
    await ctrl.elegirMarca(17, 2007);

    versionesPendientes.resolver({ tipo: "ok", datos: VERSIONES });
    await pVersiones;

    expect(estados.at(-1)).toMatchObject({
      marcaElegida: 17,
      modeloElegido: null,
      versiones: { tipo: "inactivo" },
    });
  });

  it("cambiarAnio resetea modelo y versiones y recarga modelos para la marca elegida", async () => {
    const estados: EstadoCascada[] = [];
    const catalogo = catalogoFalso();
    catalogo.modelos
      .mockResolvedValueOnce({ tipo: "ok", datos: ["PALIO"] })
      .mockResolvedValueOnce({ tipo: "ok", datos: ["CRONOS"] });
    const ctrl = crearControladorCascada({ catalogo, onEstado: (e) => estados.push(e) });

    await ctrl.elegirMarca(16, 2007);
    await ctrl.elegirModelo("PALIO", 2007);

    ctrl.cambiarAnio(2022);
    await Promise.resolve();
    await Promise.resolve();

    expect(catalogo.modelos).toHaveBeenLastCalledWith(16, 2022);
    expect(estados.at(-1)).toMatchObject({
      marcaElegida: 16,
      modeloElegido: null,
      modelos: { tipo: "listo", items: ["CRONOS"] },
      versiones: { tipo: "inactivo" },
    });

    ctrl.cambiarAnio(null);
    expect(estados.at(-1)).toMatchObject({
      marcaElegida: 16,
      modeloElegido: null,
      modelos: { tipo: "inactivo" },
      versiones: { tipo: "inactivo" },
    });
  });

  it("en error de marcas, modelos o versiones, reintentar vuelve a consultar solo el paso fallido", async () => {
    const estados: EstadoCascada[] = [];
    const catalogo = catalogoFalso();
    catalogo.marcas
      .mockResolvedValueOnce({ tipo: "timeout" })
      .mockResolvedValueOnce({ tipo: "ok", datos: MARCAS });
    catalogo.modelos
      .mockResolvedValueOnce({ tipo: "sin_conexion" })
      .mockResolvedValueOnce({ tipo: "ok", datos: MODELOS });
    catalogo.versiones
      .mockResolvedValueOnce({ tipo: "error", status: 502 })
      .mockResolvedValueOnce({ tipo: "ok", datos: VERSIONES });
    const ctrl = crearControladorCascada({ catalogo, onEstado: (e) => estados.push(e) });

    await ctrl.cargarMarcas();
    expect(estados.at(-1)?.marcas).toEqual({ tipo: "error" });
    ctrl.reintentar(2007);
    await Promise.resolve();
    await Promise.resolve();
    expect(estados.at(-1)?.marcas).toEqual({ tipo: "listo", items: MARCAS });

    await ctrl.elegirMarca(16, 2007);
    expect(estados.at(-1)?.modelos).toEqual({ tipo: "error" });
    ctrl.reintentar(2007);
    await Promise.resolve();
    await Promise.resolve();
    expect(estados.at(-1)?.modelos).toEqual({ tipo: "listo", items: MODELOS });

    await ctrl.elegirModelo("PALIO", 2007);
    expect(estados.at(-1)?.versiones).toEqual({ tipo: "error" });
    ctrl.reintentar(2007);
    await Promise.resolve();
    await Promise.resolve();
    expect(estados.at(-1)?.versiones).toEqual({ tipo: "listo", items: VERSIONES });
  });

  it("cancelar descarta respuestas pendientes al desmontar", async () => {
    const estados: EstadoCascada[] = [];
    const marcasPendientes = pendiente<ResultadoCatalogo<MarcaVehiculo[]>>();
    const catalogo = catalogoFalso({ marcas: () => marcasPendientes.promesa });
    const ctrl = crearControladorCascada({ catalogo, onEstado: (e) => estados.push(e) });

    const p = ctrl.cargarMarcas();
    ctrl.cancelar();
    marcasPendientes.resolver({ tipo: "ok", datos: MARCAS });
    await p;

    expect(estados).toHaveLength(1);
    expect(estados[0]?.marcas).toEqual({ tipo: "cargando" });
  });
});

describe("VistaCascadaVehiculo", () => {
  it("marcas cargando: muestra «Cargando marcas…» y deshabilita los 3 selects", () => {
    const h = vista({ estado: { ...ESTADO_CASCADA_INICIAL, marcas: { tipo: "cargando" } } });
    expect(h).toContain("Cargando marcas…");
    expect(h).toMatch(/<select[^>]*name="marca"[^>]*disabled=""/);
    expect(h).toMatch(/<select[^>]*name="modelo"[^>]*disabled=""/);
    expect(h).toMatch(/<select[^>]*name="version"[^>]*disabled=""/);
    expect(h).toContain("Volver a la búsqueda por texto");
  });

  it("marcas listas: habilita Marca en el orden recibido y mantiene Modelo y Versión deshabilitados", () => {
    const h = vista({ estado: { ...ESTADO_CASCADA_INICIAL, marcas: { tipo: "listo", items: MARCAS } } });
    const selectMarca = h.match(/<select[^>]*name="marca"[^>]*>/)?.[0] ?? "";
    expect(selectMarca).not.toContain('disabled=""');
    expect(h).toContain("Elegí la marca");
    expect(h.indexOf("FIAT")).toBeLessThan(h.indexOf("CHEVROLET"));
    expect(h.indexOf("CHEVROLET")).toBeLessThan(h.indexOf("ALFA ROMEO"));
    expect(h).toMatch(/<select[^>]*name="modelo"[^>]*disabled=""/);
    expect(h).toMatch(/<select[^>]*name="version"[^>]*disabled=""/);
  });

  it("modelos cargando y modelos vacíos: muestra «Cargando modelos…» y la ayuda exacta del año", () => {
    const cargando = vista({
      estado: {
        ...ESTADO_CASCADA_INICIAL,
        marcas: { tipo: "listo", items: MARCAS },
        marcaElegida: 16,
        modelos: { tipo: "cargando" },
      },
    });
    expect(cargando).toContain("Cargando modelos…");
    expect(cargando).toMatch(/<select[^>]*name="modelo"[^>]*disabled=""/);

    const vacio = vista({
      anio: 2007,
      estado: {
        ...ESTADO_CASCADA_INICIAL,
        marcas: { tipo: "listo", items: MARCAS },
        marcaElegida: 3,
        modelos: { tipo: "listo", items: [] },
      },
    });
    expect(vacio).toContain("No hay modelos de esa marca para el año 2007");
    expect(vacio).toMatch(/<select[^>]*name="modelo"[^>]*disabled=""/);
  });

  it("modelos y versiones listos: habilita cada paso y renderiza sus opciones", () => {
    const cargandoVersiones = vista({
      estado: {
        marcas: { tipo: "listo", items: MARCAS },
        marcaElegida: 16,
        modelos: { tipo: "listo", items: MODELOS },
        modeloElegido: "PALIO",
        versiones: { tipo: "cargando" },
      },
    });
    expect(cargandoVersiones).toContain("Cargando versiones…");
    expect(cargandoVersiones).toMatch(/<select[^>]*name="version"[^>]*disabled=""/);

    const listo = vista({
      estado: {
        marcas: { tipo: "listo", items: MARCAS },
        marcaElegida: 16,
        modelos: { tipo: "listo", items: MODELOS },
        modeloElegido: "PALIO",
        versiones: { tipo: "listo", items: VERSIONES },
      },
    });
    const selectVersion = listo.match(/<select[^>]*name="version"[^>]*>/)?.[0] ?? "";
    expect(selectVersion).not.toContain('disabled=""');
    expect(listo).toContain("Elegí la versión");
    expect(listo).toContain("FIAT PALIO 1.4 ELX 5 PTAS.");
    expect(listo).toContain("FIAT PALIO 1.4 FIRE 3 PTAS.");
  });

  it("error de catálogo: muestra aviso y botón «Reintentar»", () => {
    const h = vista({
      estado: {
        ...ESTADO_CASCADA_INICIAL,
        marcas: { tipo: "listo", items: MARCAS },
        marcaElegida: 16,
        modelos: { tipo: "error" },
      },
    });
    expect(h).toContain("No pudimos cargar el catálogo. Probá de nuevo");
    expect(h).toMatch(/<button[^>]*type="button"[^>]*>Reintentar<\/button>/);
  });

  it("error de validación: marca el select de versión con aria-invalid y muestra el mensaje", () => {
    const h = vista({ error: "Elegí un vehículo de la lista" });
    const selectVersion = h.match(/<select[^>]*name="version"[^>]*>/)?.[0] ?? "";
    expect(selectVersion).toContain('aria-invalid="true"');
    expect(h).toContain("Elegí un vehículo de la lista");
  });
});
