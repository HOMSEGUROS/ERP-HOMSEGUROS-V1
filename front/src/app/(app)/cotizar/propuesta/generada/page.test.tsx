import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ verifySession: vi.fn(), redirect: vi.fn() }));

vi.mock("../../../../../lib/auth/dal", () => ({ verifySession: m.verifySession }));
vi.mock("next/navigation", () => ({
  redirect: m.redirect,
  usePathname: () => "/cotizar/propuesta/generada",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import { PropuestaGenerada } from "../../../../../components/cotizar/propuesta-generada";
import Page from "./page";

beforeEach(() => {
  vi.resetAllMocks();
  m.redirect.mockImplementation((ruta: string) => {
    throw new Error(ruta);
  });
});

describe("pantalla de la propuesta generada", () => {
  it("el PAS la ve", async () => {
    m.verifySession.mockResolvedValue({ usuarioId: "u1", rol: "pas" });
    expect((await Page()).props.children.type).toBe(PropuestaGenerada);
  });

  it("el rol de red es redirigido a /red aunque llegue directo a la página", async () => {
    m.verifySession.mockResolvedValue({ usuarioId: "u2", rol: "administrativo" });
    await expect(Page()).rejects.toThrow("/red");
  });
});
