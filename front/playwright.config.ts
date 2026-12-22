import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
// Por defecto los precios y el catálogo salen de `e2e/support/servidor-falso.mjs`, que reenvía el resto a Supabase
// local. Con `E2E_MERCANTIL_REAL=1` la app usa las Edge Functions reales, que registran cotizaciones en Mercantil.
const REAL = process.env.E2E_MERCANTIL_REAL === "1";
const URL_FALSA = "http://127.0.0.1:54399";

const app = {
  command: `npm run dev -- --port ${PORT}`,
  url: `http://localhost:${PORT}`,
  timeout: 120_000,
};

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  // Los tests comparten una base local con datos sembrados: un solo worker evita
  // que escritorio y mobile se pisen al sembrar y limpiar.
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Evidencia de la política (docs/politica-evidencia.md): trace, video y captura
    // siempre activos. Genera artefactos pesados a propósito. Si el CI se vuelve lento,
    // bajar a "retain-on-failure".
    trace: "on",
    video: "on",
    screenshot: "on",
    // Para grabar videos legibles: `E2E_SLOWMO=600 npm run e2e -- <spec> --timeout=120000`.
    // Sin la variable no hay demora, así que el CI no se vuelve lento.
    launchOptions: { slowMo: Number(process.env.E2E_SLOWMO ?? 0) },
  },
  projects: [
    { name: "escritorio", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: REAL
    ? { ...app, reuseExistingServer: !process.env.CI }
    : [
        { command: "node e2e/support/servidor-falso.mjs", url: `${URL_FALSA}/falso`, reuseExistingServer: false },
        // Sin reusar: una app ya levantada en este puerto podría estar conectada a los precios reales.
        { ...app, env: { NEXT_PUBLIC_SUPABASE_URL: URL_FALSA }, reuseExistingServer: false },
      ],
});
