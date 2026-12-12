// Autenticación del PAS en POST /cotizar (ADR-006, ERP-300).
//
// El gateway de Supabase solo comprueba la firma del JWT: la anon key, que es
// pública, también la pasa. Por eso el handler vuelve a validar:
//   1. Pregunta a Supabase Auth (GET /auth/v1/user) quién es el dueño del token.
//      Rechaza tokens sin usuario (anon key), vencidos o revocados.
//   2. Lee la fila de `usuario` con ese mismo token (RLS) y exige rol `pas` y
//      estado `activo`.
// Ante cualquier duda no deja pasar: si Supabase no responde, es 503, nunca 200.

export const TIEMPO_ESPERA_AUTH_MS = 5_000;

export type ResultadoAutenticacion =
  | { ok: true; usuarioId: string }
  | {
    ok: false;
    status: 401 | 403 | 503;
    code: "NO_AUTENTICADO" | "SIN_PERMISO" | "AUTENTICACION_NO_DISPONIBLE";
  };

export interface Autenticador {
  autenticar(req: Request): Promise<ResultadoAutenticacion>;
}

export interface ConfigAutenticadorSupabase {
  url: string;
  anonKey: string;
  tiempoEsperaMs?: number;
  fetchImpl?: typeof fetch;
}

const NO_AUTENTICADO = { ok: false, status: 401, code: "NO_AUTENTICADO" } as const;
const SIN_PERMISO = { ok: false, status: 403, code: "SIN_PERMISO" } as const;
const NO_DISPONIBLE = { ok: false, status: 503, code: "AUTENTICACION_NO_DISPONIBLE" } as const;

// Lanzada cuando Supabase no puede dar una respuesta confiable.
class ServicioNoDisponible extends Error {}

function tokenBearer(req: Request): string | null {
  const partes = (req.headers.get("authorization") ?? "").trim().split(/\s+/);
  if (partes.length !== 2 || partes[0].toLowerCase() !== "bearer" || partes[1] === "") return null;
  return partes[1];
}

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

export class AutenticadorSupabase implements Autenticador {
  private readonly url: string;
  private readonly anonKey: string;
  private readonly tiempoEsperaMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(config: ConfigAutenticadorSupabase) {
    this.url = config.url.replace(/\/+$/, "");
    this.anonKey = config.anonKey;
    this.tiempoEsperaMs = config.tiempoEsperaMs ?? TIEMPO_ESPERA_AUTH_MS;
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  async autenticar(req: Request): Promise<ResultadoAutenticacion> {
    const token = tokenBearer(req);
    if (token === null) return NO_AUTENTICADO;

    try {
      const usuarioId = await this.usuarioDelToken(token);
      if (usuarioId === null) return NO_AUTENTICADO;
      return (await this.esPasActivo(token, usuarioId)) ? { ok: true, usuarioId } : SIN_PERMISO;
    } catch {
      // ServicioNoDisponible o cualquier fallo inesperado: no se deja pasar.
      return NO_DISPONIBLE;
    }
  }

  private async pedir(ruta: string, token: string): Promise<Response> {
    try {
      return await this.fetchImpl(`${this.url}${ruta}`, {
        method: "GET",
        headers: { apikey: this.anonKey, authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(this.tiempoEsperaMs),
      });
    } catch {
      throw new ServicioNoDisponible("sin respuesta de Supabase");
    }
  }

  private async cuerpo(res: Response): Promise<unknown> {
    try {
      return await res.json();
    } catch {
      throw new ServicioNoDisponible("respuesta que no es JSON");
    }
  }

  // null: Supabase Auth no reconoce al dueño del token (inválido, vencido, anon key).
  private async usuarioDelToken(token: string): Promise<string | null> {
    const res = await this.pedir("/auth/v1/user", token);
    if (res.status === 401 || res.status === 403) return null;
    if (!res.ok) throw new ServicioNoDisponible(`auth ${res.status}`);
    const cuerpo = await this.cuerpo(res);
    if (!esRegistro(cuerpo) || typeof cuerpo.id !== "string" || cuerpo.id === "") {
      throw new ServicioNoDisponible("respuesta sin id de usuario");
    }
    return cuerpo.id;
  }

  private async esPasActivo(token: string, usuarioId: string): Promise<boolean> {
    const ruta = `/rest/v1/usuario?select=rol,estado&id=eq.${encodeURIComponent(usuarioId)}`;
    const res = await this.pedir(ruta, token);
    if (!res.ok) throw new ServicioNoDisponible(`usuario ${res.status}`);
    const filas = await this.cuerpo(res);
    if (!Array.isArray(filas) || filas.length !== 1) return false;
    const fila = filas[0];
    return esRegistro(fila) && fila.rol === "pas" && fila.estado === "activo";
  }
}

// Arma el autenticador con las variables que Supabase inyecta en cada Edge
// Function. Sin ellas devuelve null y el handler responde 503.
export function autenticadorPorDefecto(): Autenticador | null {
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anonKey) return null;
  return new AutenticadorSupabase({ url, anonKey });
}
