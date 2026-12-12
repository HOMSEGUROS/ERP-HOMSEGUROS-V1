// Prueba de la autenticación de POST /cotizar (ERP-300) contra el Supabase LOCAL, con las cuentas de
// `supabase/seed.sql`. No es un test de `deno test`: usa la red. No llama a Mercantil.
//
// Uso (desde la raíz del repo, con `supabase start` corriendo):
//   docker run --rm --network host -e API_URL=http://127.0.0.1:54321 -e ANON_KEY=<anon key local> \
//     -v "$PWD":/app -w /app denoland/deno:latest \
//     run --allow-net --allow-env --no-lock supabase/functions/cotizar/e2e_auth_local.ts
// La anon key local sale de `supabase status`. Sale con código 1 si algún caso no da lo esperado.

import { AutenticadorSupabase } from "../_shared/auth.ts";

const url = Deno.env.get("API_URL");
const anon = Deno.env.get("ANON_KEY");
if (!url || !anon) {
  console.error("Faltan API_URL y ANON_KEY");
  Deno.exit(1);
}

const autenticador = new AutenticadorSupabase({ url, anonKey: anon });

async function tokenDe(email: string, password: string): Promise<string> {
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anon!, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const cuerpo = await res.json();
  if (typeof cuerpo.access_token !== "string") throw new Error(`login fallido para ${email}`);
  return cuerpo.access_token;
}

const pedido = (token?: string) =>
  new Request("http://local/cotizar", {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

const casos: Array<[string, string | undefined, number | "ok"]> = [
  ["sin token", undefined, 401],
  ["anon key", anon, 401],
  ["token alterado", "eyJhbGciOiJIUzI1NiJ9.e30.firma-falsa", 401],
  ["PAS (Martín Gómez)", await tokenDe("martin.gomez@hom.com.ar", "Martin2026"), "ok"],
  ["directivo (Laura Ríos)", await tokenDe("laura.rios@hom.com.ar", "Red2026"), 403],
  ["administrativo (Pablo Sosa)", await tokenDe("pablo.sosa@hom.com.ar", "Admin2026"), 403],
];

let fallos = 0;
for (const [nombre, token, esperado] of casos) {
  const r = await autenticador.autenticar(pedido(token));
  const obtenido = r.ok ? "ok" : r.status;
  const bien = obtenido === esperado;
  if (!bien) fallos++;
  console.log(`${bien ? "OK   " : "FALLO"} ${nombre.padEnd(28)} esperado ${esperado}, obtenido ${obtenido}`);
}
Deno.exit(fallos === 0 ? 0 : 1);
