import { redirect } from "next/navigation";

import { ResumenPropuesta } from "../../../../components/cotizar/resumen-propuesta";
import { verifySession } from "../../../../lib/auth/dal";
import { UsuarioRepoSupabase } from "../../../../lib/auth/provider.supabase";
import { inicioDelRol } from "../../../../lib/auth/validation";

// «Resumen de propuesta» (ERP-95). El layout de /cotizar no se vuelve a ejecutar al navegar entre sus pantallas,
// por eso la página verifica la sesión por su cuenta. El nombre del PAS sale siempre de la sesión.
export default async function Page() {
  const { usuarioId, rol } = await verifySession();
  if (rol !== "pas") {
    redirect(inicioDelRol(rol));
  }
  const usuario = await new UsuarioRepoSupabase().porId(usuarioId);
  if (!usuario) redirect("/");

  return (
    <main className="mx-auto w-full max-w-3xl p-4 md:p-6 lg:mx-0 lg:max-w-none lg:p-8">
      <ResumenPropuesta nombrePas={usuario.nombre} />
    </main>
  );
}
