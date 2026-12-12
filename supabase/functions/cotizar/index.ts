// Entry point de la Edge Function — cotizar (ADR-005)

import { handleCotizar } from "./handler.ts";

function origenCors(): Record<string, string> {
  const origen = Deno.env.get("CORS_ORIGIN");
  if (!origen || origen === "*") return {};
  return { "access-control-allow-origin": origen };
}

function json(status: number, payload: unknown, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json", ...origenCors(), ...extraHeaders },
  });
}

function conCors(res: Response): Response {
  const extra = origenCors();
  const keys = Object.keys(extra);
  if (keys.length === 0) return res;
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
}

function esRutaCotizar(pathname: string): boolean {
  return pathname === "/cotizar" || pathname.endsWith("/cotizar");
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);

  if (!esRutaCotizar(url.pathname)) {
    return json(404, { error: { code: "RUTA_NO_ENCONTRADA" } });
  }

  if (req.method !== "POST") {
    return json(405, { error: { code: "METODO_NO_PERMITIDO" } }, { allow: "POST" });
  }

  return conCors(await handleCotizar(req));
}

// El runtime de Edge Functions solo atiende requests si el módulo llama a Deno.serve (ADR-005).
Deno.serve(handler);
