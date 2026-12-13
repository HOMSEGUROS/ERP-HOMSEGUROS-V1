import { redirect } from "next/navigation";

import { PropuestaProvisoria } from "../../../../components/cotizar/propuesta-provisoria";
import { verifySession } from "../../../../lib/auth/dal";
import { inicioDelRol } from "../../../../lib/auth/validation";

// ERP-104 (SUP-14): propuesta provisoria con los planes elegidos, hasta ERP-95. El layout de /cotizar no se vuelve
// a ejecutar al navegar entre sus pantallas, por eso la página verifica la sesión por su cuenta.
export default async function Page() {
  const { rol } = await verifySession();
  if (rol !== "pas") {
    redirect(inicioDelRol(rol));
  }

  return (
    <main className="mx-auto w-full max-w-3xl p-4 md:p-6 lg:mx-0 lg:max-w-none lg:p-8">
      <PropuestaProvisoria />
    </main>
  );
}
