import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ResultadoHub } from "./hub";
import type { VehiculoCotizacion } from "./vehiculo";

const verifySession = vi.fn();
const getAccessToken = vi.fn();
const cotizarHub = vi.fn();
const construido = vi.fn();

vi.mock("../auth/dal", () => ({ verifySession: () => verifySession() }));
vi.mock("../auth/session", () => ({ getAccessToken: () => getAccessToken() }));
vi.mock("./hub.http", () => ({
  HubCotizacionesHttp: class {
    constructor(opciones: unknown) {
      construido(opciones);
    }
    cotizar = cotizarHub;
  },
}));

import { cotizarVehiculoAccion } from "./cotizador.acciones";

const URL_SUPABASE = "http://127.0.0.1:54321";
const TOKEN = "jwt-secreto-del-pas";

const VEHICULO: VehiculoCotizacion = {
  patente: "AB123CD",
  marca: "VOLKSWAGEN",
  modelo: "GOL TREND",
  anio: 2020,
  codigoPostal: "7000",
  localidad: "Tandil",
  uso: "particular",
  gnc: false,
  ceroKm: false,
  sumaAsegurada: 5000000,
};

const OK: ResultadoHub = {
  tipo: "ok",
  planes: [
    {
      proveedorId: "prov_mercantil_andina",
      prima: 85000,
      moneda: "ARS",
      cobertura: "Todo riesgo",
      vigenciaDesde: "2026-12-10",
      vigenciaHasta: "2027-06-10",
      estimado: false,
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL_SUPABASE);
  verifySession.mockResolvedValue({ usuarioId: "u1", rol: "pas" });
  getAccessToken.mockResolvedValue(TOKEN);
  cotizarHub.mockResolvedValue(OK);
});

describe("cotizarVehiculoAccion (Server Action, ERP-330)", () => {
  it("un PAS cotiza: arma la solicitud, manda el token y devuelve lo que responde el hub", async () => {
    const resultado = await cotizarVehiculoAccion(VEHICULO);

    expect(resultado).toEqual(OK);
    expect(cotizarHub).toHaveBeenCalledTimes(1);
    expect(cotizarHub).toHaveBeenCalledWith(
      {
        ramo: "automotor",
        vehiculo: { marca: "VOLKSWAGEN", modelo: "GOL TREND", anio: 2020, patente: "AB123CD" },
        codigoPostal: "7000",
        localidad: "Tandil",
        uso: "particular",
        gnc: false,
        ceroKm: false,
        sumaAsegurada: 5000000,
      },
      { token: TOKEN },
    );
  });

  it("un PAS cotiza con vehículo del catálogo (infoauto + nombre, sin marca, modelo ni suma)", async () => {
    const vehiculoCatalogo: VehiculoCotizacion = {
      patente: "AB123CD",
      infoauto: 180234,
      nombre: "VOLKSWAGEN GOL TREND 1.6",
      anio: 2020,
      codigoPostal: "7000",
      localidad: "Tandil",
      uso: "particular",
      gnc: false,
      ceroKm: false,
    };
    const resultado = await cotizarVehiculoAccion(vehiculoCatalogo);

    expect(resultado).toEqual(OK);
    expect(cotizarHub).toHaveBeenCalledWith(
      {
        ramo: "automotor",
        vehiculo: { infoauto: 180234, anio: 2020, patente: "AB123CD" },
        codigoPostal: "7000",
        localidad: "Tandil",
        uso: "particular",
        gnc: false,
        ceroKm: false,
      },
      { token: TOKEN },
    );
  });

  it("llama al hub en la URL de las Edge Functions derivada de la URL de Supabase", async () => {
    await cotizarVehiculoAccion(VEHICULO);
    expect(construido).toHaveBeenCalledWith({ url: `${URL_SUPABASE}/functions/v1/cotizar` });
  });

  it("no duplica la barra si la URL de Supabase termina en barra", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", `${URL_SUPABASE}/`);
    await cotizarVehiculoAccion(VEHICULO);
    expect(construido).toHaveBeenCalledWith({ url: `${URL_SUPABASE}/functions/v1/cotizar` });
  });

  it.each<ResultadoHub>([
    { tipo: "timeout" },
    { tipo: "sin_conexion" },
    { tipo: "error_hub", status: 502 },
  ])("devuelve tal cual la falla del hub: %j", async (falla) => {
    cotizarHub.mockResolvedValue(falla);
    expect(await cotizarVehiculoAccion(VEHICULO)).toEqual(falla);
  });

  it("la respuesta no lleva el token ni la URL del hub", async () => {
    for (const falla of [OK, { tipo: "timeout" }, { tipo: "error_hub", status: 401 }] as ResultadoHub[]) {
      cotizarHub.mockResolvedValue(falla);
      const texto = JSON.stringify(await cotizarVehiculoAccion(VEHICULO));
      expect(texto).not.toContain(TOKEN);
      expect(texto).not.toContain(URL_SUPABASE);
    }
  });

  it.each(["directivo", "administrativo"])("el rol %s no cotiza", async (rol) => {
    verifySession.mockResolvedValue({ usuarioId: "u2", rol });
    await expect(cotizarVehiculoAccion(VEHICULO)).rejects.toThrow("Sin permiso");
    expect(cotizarHub).not.toHaveBeenCalled();
    expect(getAccessToken).not.toHaveBeenCalled();
  });

  it("sin sesión válida verifySession corta antes de llamar al hub", async () => {
    verifySession.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(cotizarVehiculoAccion(VEHICULO)).rejects.toThrow("NEXT_REDIRECT");
    expect(cotizarHub).not.toHaveBeenCalled();
  });

  it.each([
    ["null", null],
    ["un texto", "AB123CD"],
    ["patente inválida", { ...VEHICULO, patente: "1234" }],
    ["año fuera de rango", { ...VEHICULO, anio: 1900 }],
    ["suma negativa", { ...VEHICULO, sumaAsegurada: -10 }],
    ["uso desconocido", { ...VEHICULO, uso: "oficial" }],
    ["un campo que falta", { ...VEHICULO, localidad: undefined }],
  ])("un vehículo inválido (%s) no llega al hub", async (_nombre, entrada) => {
    const resultado = await cotizarVehiculoAccion(entrada);
    expect(resultado).toEqual({ tipo: "error_hub", status: 400 });
    expect(cotizarHub).not.toHaveBeenCalled();
  });

  it("no manda al hub claves que el vehículo no tiene", async () => {
    await cotizarVehiculoAccion({ ...VEHICULO, conductor: { dni: "30111222" }, rol: "directivo" });
    const [solicitud] = cotizarHub.mock.calls[0];
    expect(Object.keys(solicitud).sort()).toEqual(
      ["ceroKm", "codigoPostal", "gnc", "localidad", "ramo", "sumaAsegurada", "uso", "vehiculo"].sort(),
    );
  });

  it("sin access token no llama al hub y responde como un 401", async () => {
    getAccessToken.mockResolvedValue(null);
    expect(await cotizarVehiculoAccion(VEHICULO)).toEqual({ tipo: "error_hub", status: 401 });
    expect(cotizarHub).not.toHaveBeenCalled();
  });

  it("sin URL de Supabase configurada no llama al hub y responde como un 500", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect(await cotizarVehiculoAccion(VEHICULO)).toEqual({ tipo: "error_hub", status: 500 });
    expect(cotizarHub).not.toHaveBeenCalled();
  });
});

it("ERP-342: revalida el DNI, lo normaliza y solo lo envía como conductor", async () => {
  await cotizarVehiculoAccion(VEHICULO, "12.345.678");
  const [solicitud] = cotizarHub.mock.calls[0];
  expect(solicitud.conductor).toEqual({ dni: "12345678" });
  expect(solicitud.vehiculo).not.toHaveProperty("dniConductor");
  await cotizarVehiculoAccion(VEHICULO, "  ");
  expect(cotizarHub.mock.calls[1][0]).not.toHaveProperty("conductor");
});

it.each([null, 12345678, {}, "123", "111111111", "12a345678", "1.2.345678"])(
  "ERP-342: rechaza DNI inválido %j antes de consultar",
  async (dni) => {
    expect(await cotizarVehiculoAccion(VEHICULO, dni)).toEqual({ tipo: "error_hub", status: 400 });
    expect(cotizarHub).not.toHaveBeenCalled();
  },
);
