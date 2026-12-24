import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ verifySession: vi.fn(), urlDelPdf: vi.fn() }));

vi.mock("../../../../../lib/auth/dal", () => ({ verifySession: m.verifySession }));
vi.mock("../../../../../lib/cotizar/propuestas.supabase", () => ({
  PropuestasRepoSupabase: class {
    urlDelPdf = m.urlDelPdf;
  },
}));

import { GET } from "./route";

const ID = "3f0c9a52-7a0e-4a35-9d5b-0a4b8f3e1c77";
const abrir = (id = ID) => GET(new Request(`http://localhost/propuestas/${id}/pdf`), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.resetAllMocks();
  m.verifySession.mockResolvedValue({ usuarioId: "u1", rol: "pas" });
  m.urlDelPdf.mockResolvedValue("https://storage.test/firmada?token=x");
});

describe("GET /propuestas/<id>/pdf (CA-17)", () => {
  it("una propuesta propia lleva a la URL firmada, sin guardarla en caché", async () => {
    const r = await abrir();
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("https://storage.test/firmada?token=x");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(m.urlDelPdf).toHaveBeenCalledWith(ID);
  });

  it("una ajena o inexistente responde 404", async () => {
    m.urlDelPdf.mockResolvedValue(null);
    expect((await abrir()).status).toBe(404);
  });

  it("un id que no es un uuid responde 404 sin consultar", async () => {
    expect((await abrir("1")).status).toBe(404);
    expect(m.urlDelPdf).not.toHaveBeenCalled();
  });

  it("un rol de red responde 404 sin consultar", async () => {
    m.verifySession.mockResolvedValue({ usuarioId: "u2", rol: "directivo" });
    expect((await abrir()).status).toBe(404);
    expect(m.urlDelPdf).not.toHaveBeenCalled();
  });

  it("sin sesión redirige `verifySession`", async () => {
    m.verifySession.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(abrir()).rejects.toThrow("NEXT_REDIRECT");
  });
});
