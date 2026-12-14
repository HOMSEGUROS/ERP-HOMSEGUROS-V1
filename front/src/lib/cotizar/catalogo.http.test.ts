import { describe, expect, it, vi } from "vitest";

import {
  CatalogoVehiculosHttp,
  TIEMPO_ESPERA_CATALOGO_MS,
  TIEMPO_ESPERA_VALOR_MS,
} from "./catalogo.http";

const URL_BASE = "http://127.0.0.1:54321/functions/v1/vehiculos";

const respuesta = (cuerpo: unknown, status = 200) =>
  new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json" },
  });

const clienteCon = (
  fetchImpl: typeof fetch,
  opciones: { url?: string; tiempoEsperaCatalogoMs?: number; tiempoEsperaValorMs?: number } = {},
) => new CatalogoVehiculosHttp({ url: opciones.url ?? URL_BASE, fetchImpl, ...opciones });

const fetchColgado: typeof fetch = (_url, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });

describe("CatalogoVehiculosHttp (ERP-333)", () => {
  it("buscar normaliza, codifica query, quita barras finales y manda Bearer token", async () => {
    const payload = { resultados: [{ infoauto: 120001, nombre: "CITROEN C3 1.5" }], total: 1 };
    const fetchImpl = vi.fn().mockResolvedValue(respuesta(payload));

    const r = await clienteCon(fetchImpl, { url: `${URL_BASE}///` }).buscar("Citroën C3", 2021, {
      token: "jwt-pas",
    });

    expect(r).toEqual({ tipo: "ok", datos: payload });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${URL_BASE}/buscar?q=Citroen%20C3&anio=2021`);
    expect(init.method).toBe("GET");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer jwt-pas");
  });

  it("marcas, modelos, versiones y valor resuelven OK incluyendo listas vacías y valor null", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(respuesta({ marcas: [{ codigo: 12, nombre: "CHEVROLET" }] }))
      .mockResolvedValueOnce(respuesta({ modelos: ["ONIX", "CAMARO SS      L|17"] }))
      .mockResolvedValueOnce(respuesta({ versiones: [] }))
      .mockResolvedValueOnce(respuesta({ valor: 18400000 }))
      .mockResolvedValueOnce(respuesta({ valor: null }));

    const cliente = clienteCon(fetchImpl);
    expect(await cliente.marcas()).toEqual({ tipo: "ok", datos: [{ codigo: 12, nombre: "CHEVROLET" }] });
    expect(await cliente.modelos(12, 2021)).toEqual({
      tipo: "ok",
      datos: ["ONIX", "CAMARO SS      L|17"],
    });
    expect(await cliente.versiones(12, 2021, "CAMARO SS L|17")).toEqual({ tipo: "ok", datos: [] });
    expect(await cliente.valor(120001, 2021)).toEqual({ tipo: "ok", datos: 18400000 });
    expect(await cliente.valor(120001, 2021)).toEqual({ tipo: "ok", datos: null });

    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual([
      `${URL_BASE}/marcas`,
      `${URL_BASE}/modelos?marca=12&anio=2021`,
      `${URL_BASE}/versiones?marca=12&anio=2021&modelo=CAMARO%20SS%20L%7C17`,
      `${URL_BASE}/valor?infoauto=120001&anio=2021`,
      `${URL_BASE}/valor?infoauto=120001&anio=2021`,
    ]);
    expect(new Headers((fetchImpl.mock.calls[0][1] as RequestInit).headers).has("authorization")).toBe(false);
  });

  it.each([400, 401, 403, 502, 504])("status %i devuelve error con ese status", async (status) => {
    const fetchImpl = vi.fn().mockResolvedValue(respuesta({ error: { code: "X" } }, status));
    expect(await clienteCon(fetchImpl).marcas()).toEqual({ tipo: "error", status });
  });

  it.each([
    ["buscar sin total", "buscar", { resultados: [] }],
    ["buscar con total negativo", "buscar", { resultados: [], total: -1 }],
    ["buscar con infoauto <= 0", "buscar", { resultados: [{ infoauto: 0, nombre: "X" }], total: 1 }],
    ["buscar con nombre vacío", "buscar", { resultados: [{ infoauto: 1, nombre: "" }], total: 1 }],
    ["marcas con codigo decimal", "marcas", { marcas: [{ codigo: 1.5, nombre: "FIAT" }] }],
    ["modelos con string vacío", "modelos", { modelos: [""] }],
    ["versiones mal formada", "versiones", { versiones: [null] }],
    ["valor con texto", "valor", { valor: "18400000" }],
    ["valor ausente", "valor", {}],
    ["JSON inválido", "marcas", "<html>"],
  ] as const)("200 con cuerpo inválido (%s) devuelve error 200", async (_caso, metodo, cuerpo) => {
    const cliente = clienteCon(vi.fn().mockResolvedValue(respuesta(cuerpo)));
    const llamadas = {
      buscar: () => cliente.buscar("palio", 2020),
      marcas: () => cliente.marcas(),
      modelos: () => cliente.modelos(12, 2020),
      versiones: () => cliente.versiones(12, 2020, "ONIX"),
      valor: () => cliente.valor(120001, 2020),
    };
    expect(await llamadas[metodo]()).toEqual({ tipo: "error", status: 200 });
  });

  it("devuelve timeout si se cuelgan las cabeceras o la lectura del cuerpo", async () => {
    expect(await clienteCon(fetchColgado, { tiempoEsperaCatalogoMs: 20 }).marcas()).toEqual({
      tipo: "timeout",
    });

    const fetchCuerpoColgado: typeof fetch = (_url, init) =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
          }),
      } as Response);
    expect(await clienteCon(fetchCuerpoColgado, { tiempoEsperaValorMs: 20 }).valor(1, 2020)).toEqual({
      tipo: "timeout",
    });
  });

  it("usa 8 s para catálogo y 18 s para valor por defecto", async () => {
    const senal = vi.spyOn(AbortSignal, "timeout");
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(respuesta({ marcas: [] }))
      .mockResolvedValueOnce(respuesta({ valor: null }));
    const cliente = clienteCon(fetchImpl);
    await cliente.marcas();
    await cliente.valor(1, 2020);
    expect(senal).toHaveBeenNthCalledWith(1, TIEMPO_ESPERA_CATALOGO_MS);
    expect(senal).toHaveBeenNthCalledWith(2, TIEMPO_ESPERA_VALOR_MS);
    expect(TIEMPO_ESPERA_CATALOGO_MS).toBe(8_000);
    expect(TIEMPO_ESPERA_VALOR_MS).toBe(18_000);
    senal.mockRestore();
  });

  it.each([new TypeError("fetch failed"), "boom"])(
    "ante error de red o inesperado (%s) devuelve sin_conexion y no lanza",
    async (error) => {
      const fetchImpl = vi.fn().mockRejectedValue(error);
      await expect(clienteCon(fetchImpl).marcas()).resolves.toEqual({ tipo: "sin_conexion" });
    },
  );
});
