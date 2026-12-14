import { beforeEach, describe, expect, it, vi } from "vitest";

const acciones = {
  buscarVehiculosAccion: vi.fn(),
  listarMarcasAccion: vi.fn(),
  listarModelosAccion: vi.fn(),
  listarVersionesAccion: vi.fn(),
  obtenerValorVehiculoAccion: vi.fn(),
};

vi.mock("./catalogo.acciones", () => ({
  buscarVehiculosAccion: (...args: unknown[]) => acciones.buscarVehiculosAccion(...args),
  listarMarcasAccion: (...args: unknown[]) => acciones.listarMarcasAccion(...args),
  listarModelosAccion: (...args: unknown[]) => acciones.listarModelosAccion(...args),
  listarVersionesAccion: (...args: unknown[]) => acciones.listarVersionesAccion(...args),
  obtenerValorVehiculoAccion: (...args: unknown[]) => acciones.obtenerValorVehiculoAccion(...args),
}));

import { CatalogoVehiculosRemoto } from "./catalogo.remoto";

beforeEach(() => vi.clearAllMocks());

describe("CatalogoVehiculosRemoto (ERP-333)", () => {
  const remoto = new CatalogoVehiculosRemoto();

  const casos = [
    ["buscar", () => remoto.buscar("palio", 2020), acciones.buscarVehiculosAccion, ["palio", 2020]],
    ["marcas", () => remoto.marcas(), acciones.listarMarcasAccion, []],
    ["modelos", () => remoto.modelos(12, 2020), acciones.listarModelosAccion, [12, 2020]],
    [
      "versiones",
      () => remoto.versiones(12, 2020, "ONIX"),
      acciones.listarVersionesAccion,
      [12, 2020, "ONIX"],
    ],
    ["valor", () => remoto.valor(120001, 2020), acciones.obtenerValorVehiculoAccion, [120001, 2020]],
  ] as const;

  it.each(casos)("delega %s en su Server Action y devuelve el resultado", async (_nombre, llamada, mock, args) => {
    mock.mockResolvedValue({ tipo: "timeout" });
    expect(await llamada()).toEqual({ tipo: "timeout" });
    expect(mock).toHaveBeenCalledWith(...args);
  });

  it.each(casos)("si %s rechaza devuelve sin_conexion y no lanza", async (_nombre, llamada, mock) => {
    mock.mockRejectedValue(new Error("Failed to find Server Action"));
    await expect(llamada()).resolves.toEqual({ tipo: "sin_conexion" });
  });
});
