import { verifySession } from "../../../../../lib/auth/dal";
import { PropuestasRepoSupabase } from "../../../../../lib/cotizar/propuestas.supabase";
import { esUuid } from "../../../../../lib/cotizar/uuid";

function noEncontrada() {
  return new Response("No encontramos la propuesta.", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

// «Ver PDF» (spec ERP-95, 4.4): lleva a una URL firmada que vence al minuto. Una propuesta ajena y una que no existe
// responden igual. Sin sesión, `verifySession` manda al inicio de sesión.
export async function GET(_pedido: Request, { params }: { params: Promise<{ id: string }> }) {
  const { rol } = await verifySession();
  const { id } = await params;
  if (rol !== "pas" || !esUuid(id)) return noEncontrada();

  const url = await new PropuestasRepoSupabase().urlDelPdf(id);
  if (!url) return noEncontrada();
  // La URL firmada da acceso al PDF: no se guarda en ninguna caché.
  return new Response(null, { status: 302, headers: { location: url, "cache-control": "no-store" } });
}
