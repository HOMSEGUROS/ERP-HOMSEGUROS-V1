import { describe, expect, it, vi } from "vitest";

import type { EstadoCotizacion } from "./estado";
import { generarPropuesta } from "./generacion";
import type { PlanCotizado } from "./hub";
import type { RespuestaGenerar } from "./propuesta";

const plan = (cobertura: string): PlanCotizado => ({
  proveedorId: "prov_mercantil_andina",
  prima: 100,
  moneda: "ARS",
  cobertura,
  vigenciaDesde: "2026-12-10",
  vigenciaHasta: "2027-01-10",
  estimado: false,
});
const PLANES = [plan("A"), plan("B"), plan("C")];
const estado = (cambio: Partial<EstadoCotizacion> = {}): EstadoCotizacion => ({
  ramo: "automotor",
  cliente: { id: "7", nombre: "María", tipoDocumento: "DNI", numeroDocumento: "30123456" },
  vehiculo: { patente: "AB123CD", nombre: "Gol", anio: 2019, codigoPostal: "1414", localidad: "CABA", uso: "particular", gnc: false, ceroKm: false },
  resultado: { tipo: "ok", planes: PLANES },
  seleccion: ["prov_mercantil_andina:2", "prov_mercantil_andina:0"],
  consultadaEn: 5,
  comentario: "Hola",
  ...cambio,
});
const ERROR: RespuestaGenerar = { tipo: "error" };

describe("generarPropuesta (RN-15, CA-7)", () => {
  it("manda el cliente, el vehículo, los planes marcados, la hora y el comentario", async () => {
    const accion = vi.fn().mockResolvedValue(ERROR);
    const e = estado();
    await generarPropuesta(e, accion);
    expect(accion).toHaveBeenCalledWith({
      cotizacionId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      cliente: e.cliente,
      vehiculo: e.vehiculo,
      planes: [PLANES[0], PLANES[2]],
      consultadaEn: 5,
      comentario: "Hola",
    });
  });

  it("reenvía el DNI del conductor en memoria para repetir la misma consulta", async () => {
    const accion = vi.fn().mockResolvedValue(ERROR);
    const e = estado({ dniConductor: "30111222" });
    await generarPropuesta(e, accion);
    expect(accion).toHaveBeenCalledWith({
      cotizacionId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      cliente: e.cliente,
      vehiculo: e.vehiculo,
      planes: [PLANES[0], PLANES[2]],
      consultadaEn: 5,
      comentario: "Hola",
      dniConductor: "30111222",
    });
  });

  it("con una propuesta anterior manda su cotización, para reemplazarla (RN-8)", async () => {
    const accion = vi.fn().mockResolvedValue(ERROR);
    const propuesta = { cotizacionId: "q1" } as EstadoCotizacion["propuesta"];
    await generarPropuesta(estado({ propuesta }), accion);
    expect(accion.mock.calls[0][0]).toMatchObject({ cotizacionId: "q1" });
  });

  it("dos toques llaman una sola vez y reciben la misma respuesta", async () => {
    let terminar: (r: RespuestaGenerar) => void = () => {};
    const accion = vi.fn(() => new Promise<RespuestaGenerar>((r) => (terminar = r)));
    const e = estado();
    const toques = [generarPropuesta(e, accion), generarPropuesta({ ...e }, accion)];
    expect(accion).toHaveBeenCalledTimes(1);
    terminar({ tipo: "cambiaron", planes: [], cambios: [] });
    const [uno, dos] = await Promise.all(toques);
    expect(uno).toBe(dos);
  });

  it("si el PAS cambió el vehículo, el segundo toque es otro pedido y sale cuando termina el primero", async () => {
    const terminar: ((r: RespuestaGenerar) => void)[] = [];
    const accion = vi.fn((entrada: unknown) => (void entrada, new Promise<RespuestaGenerar>((r) => terminar.push(r))));
    const gol = estado();
    const hilux = { ...gol, vehiculo: { ...gol.vehiculo!, nombre: "Hilux" } };
    const primera = generarPropuesta(gol, accion);
    const segunda = generarPropuesta(hilux, accion);
    expect(generarPropuesta({ ...hilux }, accion)).toBe(segunda);
    expect(accion).toHaveBeenCalledTimes(1);
    terminar[0]({ tipo: "cambiaron", planes: [], cambios: [] });
    expect((await primera).tipo).toBe("cambiaron");
    await vi.waitFor(() => expect(accion).toHaveBeenCalledTimes(2));
    expect(accion.mock.calls[1][0]).toMatchObject({ vehiculo: { nombre: "Hilux" } });
    terminar[1](ERROR);
    expect(await segunda).toEqual(ERROR);
  });

  it("los intentos de una cotización llevan el mismo id y los de otra, uno distinto (RN-8)", async () => {
    const accion = vi.fn((entrada: unknown) => (void entrada, Promise.resolve(ERROR)));
    const e = estado();
    await generarPropuesta(e, accion);
    await generarPropuesta({ ...e, comentario: "Otro" }, accion);
    await generarPropuesta(estado(), accion);
    const [uno, dos, otra] = accion.mock.calls.map(([entrada]) => (entrada as { cotizacionId: string }).cotizacionId);
    expect(dos).toBe(uno);
    expect(otra).not.toBe(uno);
  });

  it("al terminar se puede volver a generar, también después de un rechazo", async () => {
    const accion = vi.fn().mockRejectedValueOnce(new Error("sin red")).mockResolvedValueOnce({ tipo: "cambiaron", planes: [], cambios: [] });
    const e = estado();
    expect(await generarPropuesta(e, accion)).toEqual(ERROR);
    expect((await generarPropuesta(e, accion)).tipo).toBe("cambiaron");
  });

  it("otra cotización no espera a la anterior", () => {
    const accion = vi.fn(() => new Promise<RespuestaGenerar>(() => {}));
    void generarPropuesta(estado(), accion);
    void generarPropuesta(estado(), accion);
    expect(accion).toHaveBeenCalledTimes(2);
  });

  it("sin cliente es un error y no llama", async () => {
    const accion = vi.fn();
    expect(await generarPropuesta(estado({ cliente: null }), accion)).toEqual(ERROR);
    expect(accion).not.toHaveBeenCalled();
  });
});
