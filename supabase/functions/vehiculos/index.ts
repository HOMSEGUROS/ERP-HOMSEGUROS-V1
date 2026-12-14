// Entry point de la Edge Function — vehiculos (ADR-005, ERP-333)

import { handleVehiculos } from "./handler.ts";

function origenCors(): Record<string, string> {
  const origen = Deno.env.get("CORS_ORIGIN");
  if (!origen || origen === "*") return {};
  return { "access-control-allow-origin": origen };
}

function conCors(res: Response): Response {
  const extra = origenCors();
  if (Object.keys(extra).length === 0) return res;
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
}

export default async function handler(req: Request): Promise<Response> {
  return conCors(await handleVehiculos(req));
}

// El runtime de Edge Functions solo atiende requests si el módulo llama a Deno.serve (ADR-005).
Deno.serve(handler);
