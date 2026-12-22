import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  pasos: [] as string[],
  upload: vi.fn(),
  remove: vi.fn(),
  createSignedUrl: vi.fn(),
  rpc: vi.fn(),
  maybeSingle: vi.fn(),
  eq: vi.fn(),
  bucket: vi.fn(),
}));

vi.mock("../supabase/server", () => ({
  createClient: async () => ({
    storage: {
      from: (nombre: string) => {
        m.bucket(nombre);
        return { upload: m.upload, remove: m.remove, createSignedUrl: m.createSignedUrl };
      },
    },
    rpc: m.rpc,
    from: () => ({ select: () => ({ eq: (...args: unknown[]) => (m.eq(...args), { maybeSingle: m.maybeSingle }) }) }),
  }),
}));

import { opcionesDePlanes, type ResumenPropuesta } from "./propuesta";
import type { DatosPropuesta } from "./propuestas";
import { PropuestasRepoSupabase } from "./propuestas.supabase";

const PLAN = { proveedorId: "prov_mercantil_andina", cobertura: "Terceros", prima: 48900, moneda: "ARS" as const };
const RESUMEN: ResumenPropuesta = {
  ramo: "automotor",
  cliente: { id: "7", nombre: "María Fernández", tipoDocumento: "DNI", numeroDocumento: "30123456", email: "maria@ejemplo.test" },
  vehiculo: { patente: "AB123CD", nombre: "Gol", anio: 2019, codigoPostal: "1414", localidad: "CABA", uso: "particular", gnc: false, ceroKm: false },
  opciones: opcionesDePlanes([PLAN, { ...PLAN, cobertura: "RC", prima: 45300 }], 7524000),
  cotizadaEn: Date.UTC(2026, 11, 17, 17, 32),
  comentario: "Hola",
};
const DATOS: DatosPropuesta = { id: "p1", cotizacionId: "q1", productorId: "u1", resumen: RESUMEN, generadaEn: new Date(Date.UTC(2026, 11, 17, 17, 40)) };
const PDF = new Uint8Array([1]);
const repo = new PropuestasRepoSupabase();
const consola = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  vi.clearAllMocks();
  m.pasos.length = 0;
  m.upload.mockImplementation(async () => (m.pasos.push("subir"), { data: {}, error: null }));
  m.rpc.mockImplementation(async () => (m.pasos.push("registrar"), { data: {}, error: null }));
  m.maybeSingle.mockResolvedValue({ data: null, error: null });
  m.remove.mockImplementation(async () => (m.pasos.push("borrar"), { data: [{}], error: null }));
});
afterEach(() => vi.unstubAllGlobals());

describe("guardar (CA-4, CA-6)", () => {
  it("sube el PDF a la carpeta del PAS, después registra y devuelve lo que muestra la pantalla", async () => {
    await expect(repo.guardar(DATOS, PDF)).resolves.toEqual({
      id: "p1",
      cotizacionId: "q1",
      generadaEn: "2026-12-17T17:40:00.000Z",
      nombreArchivo: "Propuesta María Fernández.pdf",
      cliente: "María Fernández",
      vehiculo: "Gol · 2019",
      cantidadOpciones: 2,
      companiaDestacada: "Mercantil Andina",
    });
    expect(m.pasos).toEqual(["subir", "registrar"]);
    expect(m.bucket).toHaveBeenCalledWith("propuestas");
    expect(m.upload).toHaveBeenCalledWith("u1/p1.pdf", PDF, { contentType: "application/pdf", upsert: false });
    const { id: _id, ...cliente } = RESUMEN.cliente;
    expect(_id).toBe("7");
    expect(m.rpc).toHaveBeenCalledWith("registrar_propuesta", {
      p_id: "p1",
      p_cotizacion_id: "q1",
      p_id_asegurado: 7,
      p_cliente: cliente,
      p_riesgo: RESUMEN.vehiculo,
      p_opciones: RESUMEN.opciones,
      p_comentario: "Hola",
      p_cotizada_en: "2026-12-17T17:32:00.000Z",
    });
  });

  it("un cliente nuevo se registra sin asegurado (CA-9)", async () => {
    const cliente = { nombre: "Nueva", tipoDocumento: "DNI", numeroDocumento: "40111222" };
    await repo.guardar({ ...DATOS, resumen: { ...RESUMEN, cliente } }, PDF);
    expect(m.rpc.mock.calls[0][1]).toMatchObject({ p_id_asegurado: null, p_cliente: cliente });
  });

  it("si falla la subida no registra nada y borra el archivo por si llegó a guardarse", async () => {
    m.upload.mockResolvedValue({ data: null, error: { message: "sin espacio" } });
    m.remove.mockResolvedValueOnce({ data: [], error: null });
    await expect(repo.guardar(DATOS, PDF)).rejects.toThrow("sin espacio");
    expect(m.rpc).not.toHaveBeenCalled();
    expect(m.remove).toHaveBeenCalledWith(["u1/p1.pdf"]);
    expect(consola).not.toHaveBeenCalled();
    m.remove.mockResolvedValueOnce({ data: null, error: new Error("sin red") });
    await expect(repo.guardar(DATOS, PDF)).rejects.toThrow("sin espacio");
    expect(String(consola.mock.calls[0].join(" "))).toContain("propuesta.pdf_huerfano");
  });

  it("si falla el registro borra el PDF y lanza", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: "propuesta: invalida" } });
    await expect(repo.guardar(DATOS, PDF)).rejects.toThrow("propuesta: invalida");
    expect(m.remove).toHaveBeenCalledWith(["u1/p1.pdf"]);
    expect(consola).not.toHaveBeenCalled();
  });

  it("si se perdió la respuesta pero la propuesta quedó guardada, no es un error ni borra el PDF", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: "fetch failed" } });
    m.maybeSingle.mockResolvedValue({ data: { id: "p1" }, error: null });
    await expect(repo.guardar(DATOS, PDF)).resolves.toMatchObject({ id: "p1", cotizacionId: "q1" });
    expect(m.remove).not.toHaveBeenCalled();
  });

  it("si tampoco se puede comprobar, borra el PDF y conserva el error original", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: "fetch failed" } });
    m.maybeSingle.mockRejectedValue(new Error("sin red"));
    await expect(repo.guardar(DATOS, PDF)).rejects.toThrow("fetch failed");
    expect(m.remove).toHaveBeenCalledWith(["u1/p1.pdf"]);
  });

  it.each<[string, () => void]>([
    ["da error", () => m.remove.mockResolvedValue({ data: null, error: new Error("sin red") })],
    ["no borra nada", () => m.remove.mockResolvedValue({ data: [], error: null })],
    ["lanza", () => m.remove.mockRejectedValue(new Error("sin red"))],
  ])("si el borrado %s lo registra sin datos del cliente y conserva el error original", async (_caso, preparar) => {
    m.rpc.mockResolvedValue({ data: null, error: { message: "propuesta: invalida" } });
    preparar();
    await expect(repo.guardar(DATOS, PDF)).rejects.toThrow("propuesta: invalida");
    const log = String(consola.mock.calls[0].join(" "));
    expect(log).toContain('"evento":"propuesta.pdf_huerfano","id":"p1"');
    expect(log).not.toMatch(/María|30123456|ejemplo\.test|AB123CD/);
  });
});

describe("urlDelPdf (CA-17)", () => {
  it("firma por 60 segundos el archivo de la propuesta", async () => {
    m.maybeSingle.mockResolvedValue({ data: { pdf_path: "u1/p1.pdf" }, error: null });
    m.createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://firmada" }, error: null });
    await expect(repo.urlDelPdf("p1")).resolves.toBe("https://firmada");
    expect(m.eq).toHaveBeenCalledWith("id", "p1");
    expect(m.createSignedUrl).toHaveBeenCalledWith("u1/p1.pdf", 60);
  });

  it("una propuesta que la RLS no deja leer es null y no firma nada", async () => {
    m.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(repo.urlDelPdf("p1")).resolves.toBeNull();
    expect(m.createSignedUrl).not.toHaveBeenCalled();
  });

  it("una falla de la base o de Storage no se confunde con una propuesta inexistente", async () => {
    m.maybeSingle.mockResolvedValueOnce({ data: null, error: { message: "base caída" } });
    await expect(repo.urlDelPdf("p1")).rejects.toThrow("base caída");
    m.maybeSingle.mockResolvedValueOnce({ data: { pdf_path: "u1/p1.pdf" }, error: null });
    m.createSignedUrl.mockResolvedValue({ data: null, error: { message: "storage caído" } });
    await expect(repo.urlDelPdf("p1")).rejects.toThrow("storage caído");
  });
});
