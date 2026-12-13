import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ verifySession: vi.fn(), redirect: vi.fn() }));

vi.mock("../../../../lib/auth/dal", () => ({ verifySession: m.verifySession }));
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

describe("pantalla de la propuesta provisoria", () => {
  it("el PAS ve la pantalla", async () => {
    m.verifySession.mockResolvedValue({ usuarioId: "u1", rol: "pas" });
    expect(await Page()).toBeTruthy();
    expect(m.redirect).not.toHaveBeenCalled();
  });

  it("el rol de red es redirigido a /red aunque llegue directo a la página", async () => {
    m.verifySession.mockResolvedValue({ usuarioId: "u2", rol: "administrativo" });
    await expect(Page()).rejects.toThrow("/red");
  });
});
