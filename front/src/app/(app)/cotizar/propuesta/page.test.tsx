import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ verifySession: vi.fn(), redirect: vi.fn(), porId: vi.fn() }));

vi.mock("../../../../lib/auth/dal", () => ({ verifySession: m.verifySession }));
vi.mock("../../../../lib/auth/provider.supabase", () => ({
  UsuarioRepoSupabase: class {
    porId = m.porId;
  },
}));
vi.mock("next/navigation", () => ({
  redirect: m.redirect,
  usePathname: () => "/cotizar/propuesta",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import Page from "./page";

class Redirigido extends Error {}

beforeEach(() => {
  vi.resetAllMocks();
  m.redirect.mockImplementation((ruta: string) => {
    throw new Redirigido(ruta);
  });
});

describe("pantalla del resumen de propuesta", () => {
  it("el PAS ve la pantalla con su propio nombre, leído con el id de la sesión", async () => {
    m.verifySession.mockResolvedValue({ usuarioId: "u1", rol: "pas" });
    m.porId.mockResolvedValue({ nombre: "Juan Pérez" });
    const pagina = await Page();
    expect(pagina.props.children.props.nombrePas).toBe("Juan Pérez");
    expect(m.porId).toHaveBeenCalledWith("u1");
    expect(m.redirect).not.toHaveBeenCalled();
  });

  it("si el usuario de la sesión no se puede leer vuelve al inicio", async () => {
    m.verifySession.mockResolvedValue({ usuarioId: "u1", rol: "pas" });
    m.porId.mockResolvedValue(null);
    await expect(Page()).rejects.toThrow("/");
  });

  it("el rol de red es redirigido a /red aunque llegue directo a la página", async () => {
    m.verifySession.mockResolvedValue({ usuarioId: "u2", rol: "administrativo" });
    await expect(Page()).rejects.toThrow("/red");
    expect(m.porId).not.toHaveBeenCalled();
  });
});
