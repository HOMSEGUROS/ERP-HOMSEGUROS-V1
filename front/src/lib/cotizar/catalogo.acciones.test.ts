import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ResultadoCatalogo } from "./catalogo";

const verifySession = vi.fn();
const getAccessToken = vi.fn();
const construido = vi.fn();
const httpMock = {
  buscar: vi.fn(),
  marcas: vi.fn(),
  modelos: vi.fn(),
  versiones: vi.fn(),
  valor: vi.fn(),
};

vi.mock("../auth/dal", () => ({ verifySession: () => verifySession() }));
vi.mock("../auth/session", () => ({ getAccessToken: () => getAccessToken() }));
vi.mock("./catalogo.http", () => ({
  CatalogoVehiculosHttp: class {
    constructor(opciones: unknown) {
      construido(opciones);
    }
    buscar = httpMock.buscar;
    marcas = httpMock.marcas;
    modelos = httpMock.modelos;
    versiones = httpMock.versiones;
    valor = httpMock.valor;
  },
}));

import {
  buscarVehiculosAccion,
  listarMarcasAccion,
  listarModelosAccion,
  listarVersionesAccion,
  obtenerValorVehiculoAccion,
} from "./catalogo.acciones";

const URL_SUPABASE = "http://127.0.0.1:54321";
const TOKEN = "jwt-secreto-del-pas";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL_SUPABASE);
  verifySession.mockResolvedValue({ usuarioId: "u1", rol: "pas" });
  getAccessToken.mockResolvedValue(TOKEN);
  httpMock.buscar.mockResolvedValue({ tipo: "ok", datos: { resultados: [], total: 0 } });
  httpMock.marcas.mockResolvedValue({ tipo: "ok", datos: [{ codigo: 12, nombre: "CHEVROLET" }] });
  httpMock.modelos.mockResolvedValue({ tipo: "ok", datos: ["ONIX"] });
  httpMock.versiones.mockResolvedValue({ tipo: "ok", datos: [{ infoauto: 1, nombre: "ONIX LT" }] });
  httpMock.valor.mockResolvedValue({ tipo: "ok", datos: 18400000 });
});

describe("catalogo.acciones (Server Actions, ERP-333)", () => {
  it("un PAS ejecuta las 5 acciones reenviando argumentos validados/normalizados y token", async () => {
    await buscarVehiculosAccion("  Citroën C3  ", 2021);
    await listarMarcasAccion();
    await listarModelosAccion(12, 2021);
    await listarVersionesAccion(12, 2021, "CAMARO SS      L|17");
    await obtenerValorVehiculoAccion(120001, 2021);

    expect(httpMock.buscar).toHaveBeenCalledWith("Citroen C3", 2021, { token: TOKEN });
    expect(httpMock.marcas).toHaveBeenCalledWith({ token: TOKEN });
    expect(httpMock.modelos).toHaveBeenCalledWith(12, 2021, { token: TOKEN });
    expect(httpMock.versiones).toHaveBeenCalledWith(12, 2021, "CAMARO SS      L|17", { token: TOKEN });
    expect(httpMock.valor).toHaveBeenCalledWith(120001, 2021, { token: TOKEN });
    expect(construido).toHaveBeenCalledWith({ url: `${URL_SUPABASE}/functions/v1/vehiculos` });
  });

  it("deriva la URL sin duplicar barra cuando NEXT_PUBLIC_SUPABASE_URL termina en /", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", `${URL_SUPABASE}/`);
    await listarMarcasAccion();
    expect(construido).toHaveBeenCalledWith({ url: `${URL_SUPABASE}/functions/v1/vehiculos` });
  });

  it.each<ResultadoCatalogo<never>>([
    { tipo: "timeout" },
    { tipo: "sin_conexion" },
    { tipo: "error", status: 502 },
  ])("devuelve sin cambios la falla %j y nunca filtra token ni URL", async (falla) => {
    httpMock.marcas.mockResolvedValue(falla);
    const r = await listarMarcasAccion();
    expect(r).toEqual(falla);
    expect(JSON.stringify(r)).not.toContain(TOKEN);
    expect(JSON.stringify(r)).not.toContain(URL_SUPABASE);
  });

  it.each(["directivo", "administrativo"])(
    "rechaza rol %s antes de validar entradas, leer token o llamar HTTP",
    async (rol) => {
      verifySession.mockResolvedValue({ usuarioId: "u2", rol });
      await expect(buscarVehiculosAccion("", 1900)).rejects.toThrow("Sin permiso");
      await expect(listarMarcasAccion()).rejects.toThrow("Sin permiso");
      await expect(listarModelosAccion(-1, 1900)).rejects.toThrow("Sin permiso");
      await expect(listarVersionesAccion(-1, 1900, "..")).rejects.toThrow("Sin permiso");
      await expect(obtenerValorVehiculoAccion(0, 1900)).rejects.toThrow("Sin permiso");
      expect(getAccessToken).not.toHaveBeenCalled();
      expect(construido).not.toHaveBeenCalled();
    },
  );

  it("si verifySession rechaza corta antes de llamar HTTP", async () => {
    verifySession.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(listarMarcasAccion()).rejects.toThrow("NEXT_REDIRECT");
    expect(construido).not.toHaveBeenCalled();
  });

  it.each([
    ["buscar texto no string", () => buscarVehiculosAccion(123, 2021)],
    ["buscar texto < 2 caracteres", () => buscarVehiculosAccion("a", 2021)],
    ["buscar año fuera de rango", () => buscarVehiculosAccion("palio", 1979)],
    ["modelos marca <= 0", () => listarModelosAccion(0, 2021)],
    ["modelos marca > 999_999_999", () => listarModelosAccion(1_000_000_000, 2021)],
    ["modelos marca decimal", () => listarModelosAccion(12.5, 2021)],
    ["modelos año inválido", () => listarModelosAccion(12, 2099)],
    ["versiones modelo vacío", () => listarVersionesAccion(12, 2021, "   ")],
    ["versiones modelo solo puntos", () => listarVersionesAccion(12, 2021, " .. ")],
    ["versiones modelo > 100", () => listarVersionesAccion(12, 2021, "a".repeat(101))],
    ["versiones marca inválida", () => listarVersionesAccion("12", 2021, "ONIX")],
    ["valor infoauto <= 0", () => obtenerValorVehiculoAccion(0, 2021)],
    ["valor infoauto > 999_999_999", () => obtenerValorVehiculoAccion(1_000_000_000, 2021)],
    ["valor año no numérico", () => obtenerValorVehiculoAccion(120001, "2021")],
  ])("entrada inválida (%s) responde error 400 sin llamar HTTP", async (_caso, llamada) => {
    expect(await llamada()).toEqual({ tipo: "error", status: 400 });
    expect(construido).not.toHaveBeenCalled();
  });

  it("sin access token responde 401 sin llamar HTTP", async () => {
    getAccessToken.mockResolvedValue(null);
    expect(await listarMarcasAccion()).toEqual({ tipo: "error", status: 401 });
    expect(construido).not.toHaveBeenCalled();
  });

  it("sin NEXT_PUBLIC_SUPABASE_URL responde 500 sin llamar HTTP", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect(await listarMarcasAccion()).toEqual({ tipo: "error", status: 500 });
    expect(construido).not.toHaveBeenCalled();
  });
});
