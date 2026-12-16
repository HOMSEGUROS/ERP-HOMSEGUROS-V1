import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ResultadoBusquedaVehiculos, ResultadoCatalogo, VersionVehiculo } from "../../lib/cotizar/catalogo";
import {
  crearControladorBusqueda,
  crearControladorValor,
  ESPERA_BUSQUEDA_MS,
  VistaBuscadorVehiculo,
  type EstadoBusqueda,
  type EstadoValorReferencia,
} from "./buscador-vehiculo";

const PALIO: VersionVehiculo = { infoauto: 160123, nombre: "FIAT PALIO 1.4 ELX 5 PTAS." };
const PALIO_LARGO: VersionVehiculo = {
  infoauto: 160999,
  nombre: "FIAT PALIO ADVENTURE LOCKER 1.8 16V FULL EQUIPAMIENTO PACK SEGURIDAD",
};
const nada = () => {};

function pendiente<T>() {
  let resolver!: (valor: T) => void;
  const promesa = new Promise<T>((r) => {
    resolver = r;
  });
  return { promesa, resolver };
}

const vista = (cambios: Partial<Parameters<typeof VistaBuscadorVehiculo>[0]> = {}) =>
  renderToStaticMarkup(
    <VistaBuscadorVehiculo
      anio={2007}
      texto=""
      version={null}
      estado={{ tipo: "inactivo" }}
      onCambiarTexto={nada}
      onElegir={nada}
      onCambiarVehiculo={nada}
      onReintentar={nada}
      {...cambios}
    />,
  );

describe("crearControladorBusqueda (CA-2 a CA-6, CA-8)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("espera 300 ms y agrupa el tipeo rápido en una sola consulta (CA-5)", async () => {
    vi.useFakeTimers();
    const estados: EstadoBusqueda[] = [];
    const buscar = vi.fn<
      (texto: string, anio: number) => Promise<ResultadoCatalogo<ResultadoBusquedaVehiculos>>
    >(async () => ({ tipo: "ok", datos: { resultados: [PALIO], total: 1 } }));
    const ctrl = crearControladorBusqueda({ catalogo: { buscar }, onEstado: (e) => estados.push(e) });

    ctrl.buscar("pa", 2007);
    vi.advanceTimersByTime(100);
    ctrl.buscar("pal", 2007);
    vi.advanceTimersByTime(100);
    ctrl.buscar("palio", 2007);
    vi.advanceTimersByTime(ESPERA_BUSQUEDA_MS - 1);
    expect(buscar).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(buscar).toHaveBeenCalledWith("palio", 2007);
    expect(estados).toEqual([{ tipo: "buscando" }, { tipo: "resultados", items: [PALIO] }]);
  });

  it("descarta respuestas fuera de orden y conserva solo la última consulta (CA-5)", async () => {
    vi.useFakeTimers();
    const estados: EstadoBusqueda[] = [];
    const primera = pendiente<ResultadoCatalogo<ResultadoBusquedaVehiculos>>();
    const segunda = pendiente<ResultadoCatalogo<ResultadoBusquedaVehiculos>>();
    const buscar = vi
      .fn<(texto: string, anio: number) => Promise<ResultadoCatalogo<ResultadoBusquedaVehiculos>>>()
      .mockReturnValueOnce(primera.promesa)
      .mockReturnValueOnce(segunda.promesa);
    const ctrl = crearControladorBusqueda({ catalogo: { buscar }, onEstado: (e) => estados.push(e) });

    ctrl.buscar("palio", 2007);
    await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_MS);

    ctrl.buscar("palio 1.4", 2007);
    await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_MS);

    segunda.resolver({ tipo: "ok", datos: { resultados: [PALIO], total: 1 } });
    await Promise.resolve();
    primera.resolver({ tipo: "ok", datos: { resultados: [PALIO_LARGO], total: 1 } });
    await Promise.resolve();

    expect(estados.at(-1)).toEqual({ tipo: "resultados", items: [PALIO] });
    expect(estados.filter((e) => e.tipo === "resultados")).toHaveLength(1);
  });

  it("no consulta con menos de 2 caracteres consultables ni sin año válido (CA-4, CA-6)", async () => {
    vi.useFakeTimers();
    const estados: EstadoBusqueda[] = [];
    const buscar = vi.fn();
    const ctrl = crearControladorBusqueda({ catalogo: { buscar }, onEstado: (e) => estados.push(e) });

    ctrl.buscar("p", 2007);
    ctrl.buscar("  a- ", 2007);
    ctrl.buscar("palio", null);
    await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_MS * 2);

    expect(buscar).not.toHaveBeenCalled();
    expect(estados).toEqual([{ tipo: "inactivo" }, { tipo: "inactivo" }, { tipo: "inactivo" }]);
  });

  it("normaliza tildes, guiones, puntos y espacios antes de consultar (CA-2, CA-3)", async () => {
    vi.useFakeTimers();
    const buscar = vi.fn<
      (texto: string, anio: number) => Promise<ResultadoCatalogo<ResultadoBusquedaVehiculos>>
    >(async () => ({ tipo: "ok", datos: { resultados: [], total: 0 } }));
    const estados: EstadoBusqueda[] = [];
    const ctrl = crearControladorBusqueda({ catalogo: { buscar }, onEstado: (e) => estados.push(e) });

    ctrl.buscar("  Pálio-1.4  ", 2007);
    await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_MS);

    expect(buscar).toHaveBeenCalledWith("Palio 1 4", 2007);
    expect(estados.at(-1)).toEqual({ tipo: "sin_resultados" });
  });

  it("en error o timeout emite error y reintentar consulta de inmediato con el mismo texto (CA-8)", async () => {
    vi.useFakeTimers();
    const estados: EstadoBusqueda[] = [];
    const buscar = vi
      .fn<(texto: string, anio: number) => Promise<ResultadoCatalogo<ResultadoBusquedaVehiculos>>>()
      .mockResolvedValueOnce({ tipo: "timeout" })
      .mockResolvedValueOnce({ tipo: "sin_conexion" })
      .mockResolvedValueOnce({ tipo: "ok", datos: { resultados: [PALIO], total: 1 } });
    const ctrl = crearControladorBusqueda({ catalogo: { buscar }, onEstado: (e) => estados.push(e) });

    ctrl.buscar("palio 1.4", 2007);
    await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_MS);
    expect(estados.at(-1)).toEqual({ tipo: "error" });

    ctrl.reintentar("palio 1.4", 2007);
    await Promise.resolve();
    expect(buscar).toHaveBeenCalledTimes(2);
    expect(buscar).toHaveBeenLastCalledWith("palio 1 4", 2007);
    expect(estados.at(-1)).toEqual({ tipo: "error" });

    ctrl.reintentar("palio 1.4", 2007);
    await Promise.resolve();
    expect(buscar).toHaveBeenCalledTimes(3);
    expect(estados.at(-1)).toEqual({ tipo: "resultados", items: [PALIO] });
  });

  it("cancelar descarta respuestas pendientes y vuelve a inactivo", async () => {
    vi.useFakeTimers();
    const estados: EstadoBusqueda[] = [];
    const respuesta = pendiente<ResultadoCatalogo<ResultadoBusquedaVehiculos>>();
    const buscar = vi.fn(() => respuesta.promesa);
    const ctrl = crearControladorBusqueda({ catalogo: { buscar }, onEstado: (e) => estados.push(e) });

    ctrl.buscar("palio", 2007);
    await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_MS);
    ctrl.cancelar();
    respuesta.resolver({ tipo: "ok", datos: { resultados: [PALIO], total: 1 } });
    await Promise.resolve();

    expect(estados.at(-1)).toEqual({ tipo: "inactivo" });
  });
});

describe("VistaBuscadorVehiculo", () => {
  it("sin año válido: deshabilita el campo y muestra «Primero ingresá el año»", () => {
    const h = vista({ anio: null });
    const input = h.match(/<input[^>]*name="vehiculo"[^>]*>/)?.[0] ?? "";
    expect(input).toContain('disabled=""');
    expect(h).toContain("Primero ingresá el año");
    expect(h).not.toContain('role="listbox"');
  });

  it("listo con año válido: habilita el campo y muestra «Escribí al menos 2 letras»", () => {
    const h = vista({ anio: 2007, estado: { tipo: "inactivo" } });
    const input = h.match(/<input[^>]*name="vehiculo"[^>]*>/)?.[0] ?? "";
    expect(input).not.toContain('disabled=""');
    expect(h).toContain('placeholder="Ej: palio 1.4"');
    expect(h).toContain("Escribí al menos 2 letras");
  });

  it("buscando: muestra «Buscando…»", () => {
    const h = vista({ texto: "palio", estado: { tipo: "buscando" } });
    expect(h).toContain("Buscando…");
    expect(h).not.toContain("Escribí al menos 2 letras");
  });

  it("resultados: lista versiones con nombres largos que cortan en varias líneas", () => {
    const h = vista({
      texto: "palio",
      estado: { tipo: "resultados", items: [PALIO, PALIO_LARGO] },
    });
    expect(h).toContain('role="listbox"');
    expect(h).toContain(PALIO.nombre);
    expect(h).toContain(PALIO_LARGO.nombre);
    expect(h).toContain("break-words");
  });

  it("sin resultados: muestra el aviso y el enlace de cascada solo si viene onAbrirCascada", () => {
    const sinCascada = vista({ texto: "zz", estado: { tipo: "sin_resultados" } });
    expect(sinCascada).toContain("No encontramos ese vehículo");
    expect(sinCascada).not.toContain("Buscar por marca y modelo");

    const conCascada = vista({ texto: "zz", estado: { tipo: "sin_resultados" }, onAbrirCascada: nada });
    expect(conCascada).toContain("No encontramos ese vehículo");
    expect(conCascada).toContain("Buscar por marca y modelo");
  });

  it("error: muestra el mensaje y el botón «Reintentar»", () => {
    const h = vista({ texto: "palio", estado: { tipo: "error" } });
    expect(h).toContain("No pudimos buscar. Probá de nuevo");
    expect(h).toMatch(/<button[^>]*type="button"[^>]*>Reintentar<\/button>/);
  });

  it("elegido: muestra nombre, «Año 2007» y «Cambiar vehículo»", () => {
    const h = vista({ anio: 2007, version: PALIO });
    expect(h).toContain(PALIO.nombre);
    expect(h).toContain("Año 2007");
    expect(h).toMatch(/<button[^>]*type="button"[^>]*>Cambiar vehículo<\/button>/);
    expect(h).not.toContain('name="vehiculo"');
  });

  it("error de validación: marca el input y muestra «Elegí un vehículo de la lista»", () => {
    const h = vista({ error: "Elegí un vehículo de la lista" });
    expect(h).toContain('aria-invalid="true"');
    expect(h).toContain("Elegí un vehículo de la lista");
  });
});

describe("crearControladorValor (CA-9, CA-11)", () => {
  it("emite cargando y luego el valor de referencia cuando el catálogo devuelve un monto positivo", async () => {
    const estados: EstadoValorReferencia[] = [];
    const valor = vi.fn<(infoauto: number, anio: number) => Promise<ResultadoCatalogo<number | null>>>(
      async () => ({ tipo: "ok", datos: 7524000 }),
    );
    const ctrl = crearControladorValor({ catalogo: { valor }, onEstado: (e) => estados.push(e) });

    await ctrl.consultar(160123, 2007);

    expect(valor).toHaveBeenCalledWith(160123, 2007);
    expect(estados).toEqual([{ tipo: "cargando" }, { tipo: "valor", monto: 7524000 }]);
  });

  it("emite no_disponible cuando el catálogo devuelve null, 0 o una falla", async () => {
    const estados: EstadoValorReferencia[] = [];
    const valor = vi
      .fn<(infoauto: number, anio: number) => Promise<ResultadoCatalogo<number | null>>>()
      .mockResolvedValueOnce({ tipo: "ok", datos: null })
      .mockResolvedValueOnce({ tipo: "ok", datos: 0 })
      .mockResolvedValueOnce({ tipo: "timeout" })
      .mockResolvedValueOnce({ tipo: "sin_conexion" })
      .mockResolvedValueOnce({ tipo: "error", status: 500 });
    const ctrl = crearControladorValor({ catalogo: { valor }, onEstado: (e) => estados.push(e) });

    for (let i = 0; i < 5; i += 1) {
      await ctrl.consultar(160123, 2007);
      expect(estados.at(-1)).toEqual({ tipo: "no_disponible" });
    }
  });

  it("descarta respuestas tardías al cambiar de vehículo o año, y limpiar vuelve a sin_vehiculo", async () => {
    const estados: EstadoValorReferencia[] = [];
    const primera = pendiente<ResultadoCatalogo<number | null>>();
    const segunda = pendiente<ResultadoCatalogo<number | null>>();
    const tercera = pendiente<ResultadoCatalogo<number | null>>();
    const valor = vi
      .fn<(infoauto: number, anio: number) => Promise<ResultadoCatalogo<number | null>>>()
      .mockReturnValueOnce(primera.promesa)
      .mockReturnValueOnce(segunda.promesa)
      .mockReturnValueOnce(tercera.promesa);
    const ctrl = crearControladorValor({ catalogo: { valor }, onEstado: (e) => estados.push(e) });

    const p1 = ctrl.consultar(160123, 2007);
    const p2 = ctrl.consultar(160999, 2008);

    segunda.resolver({ tipo: "ok", datos: 9100000 });
    await p2;
    primera.resolver({ tipo: "ok", datos: 7524000 });
    await p1;

    expect(estados.at(-1)).toEqual({ tipo: "valor", monto: 9100000 });
    expect(estados.filter((e) => e.tipo === "valor")).toHaveLength(1);

    const p3 = ctrl.consultar(160123, 2009);
    ctrl.limpiar();
    tercera.resolver({ tipo: "ok", datos: 8000000 });
    await p3;

    expect(estados.at(-1)).toEqual({ tipo: "sin_vehiculo" });
  });
});
