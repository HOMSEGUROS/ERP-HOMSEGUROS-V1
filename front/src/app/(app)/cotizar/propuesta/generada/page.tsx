import { redirect } from "next/navigation";

import { PropuestaGenerada } from "../../../../../components/cotizar/propuesta-generada";
import { verifySession } from "../../../../../lib/auth/dal";
import { inicioDelRol } from "../../../../../lib/auth/validation";

// «Propuesta generada» (ERP-95). El layout de /cotizar no se vuelve a ejecutar al navegar entre sus pantallas,
// por eso la página verifica la sesión por su cuenta.
export default async function Page() {
  const { rol } = await verifySession();
  if (rol !== "pas") {
    redirect(inicioDelRol(rol));
  }

  return (
    <main className="mx-auto w-full max-w-3xl p-4 md:p-6 lg:mx-0 lg:max-w-none lg:p-8">
      <PropuestaGenerada />
    </main>
  );
}
