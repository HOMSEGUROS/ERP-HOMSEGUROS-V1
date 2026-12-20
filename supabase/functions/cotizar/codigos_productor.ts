// ERP-342. Una consulta por petición, sin service role ni caché entre PAS.
import { TIEMPO_ESPERA_AUTH_MS } from "../_shared/auth.ts";

export interface Convenio {
  productor: string;
  organizador: string | null;
}
export type Convenios = {
  prov_mercantil_andina?: Convenio | null;
  prov_sancor_seguros?: Convenio | null;
};

export async function resolverConvenios(req: Request, usuarioId: string): Promise<Convenios> {
  const base = Deno.env.get("SUPABASE_URL");
  const apikey = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = req.headers.get("authorization");
  if (!base || !apikey || !authorization) throw new Error("Sin sesión");

  const url = new URL("/rest/v1/convenio_productor", base);
  url.searchParams.set("select", "id_productor,codigo_productor,codigo_organizador,aseguradora(codigo)");
  url.searchParams.set("id_productor", "eq." + usuarioId);
  url.searchParams.set("activo", "eq.true");
  const res = await fetch(url, {
    headers: { apikey, authorization },
    signal: AbortSignal.timeout(TIEMPO_ESPERA_AUTH_MS),
    redirect: "error",
  });
  if (res.status !== 200) throw new Error("Consulta de convenios fallida");
  const filas = await res.json();
  if (!Array.isArray(filas)) throw new Error("Respuesta de convenios inválida");
  const convenios: Convenios = {};
  for (const fila of filas) {
    const id: unknown = fila?.aseguradora?.codigo;
    if (fila?.id_productor !== usuarioId || typeof id !== "string") {
      throw new Error("Convenio sin identidad verificable");
    }
    if (id !== "prov_mercantil_andina" && id !== "prov_sancor_seguros") continue;
    // Ausente = sin convenio. Null = combinación ambigua, inutilizable solo para ese canal.
    convenios[id] = id in convenios ? null : {
      productor: fila.codigo_productor,
      organizador: fila.codigo_organizador,
    };
  }
  return convenios;
}
