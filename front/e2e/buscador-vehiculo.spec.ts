import { expect, test, type Page } from "@playwright/test";
import { limpiar, PASSWORD, PAS_A, sembrar } from "./support/datos";

// ERP-333 (R10 / T-13): buscador de vehículo conectado al catálogo de Mercantil y cotización real.
// No corre por defecto porque registra cotizaciones de prueba en apidev y requiere las funciones locales:
//
//   supabase functions serve --env-file <archivo-con-MERCANTIL_*>
//   E2E_MERCANTIL_REAL=1 npm run e2e -- buscador-vehiculo.spec.ts
//
// Para grabar videos de evidencia: agregar `E2E_SLOWMO=700 E2E_ACCIONES=1 --timeout=240000`.
// Usa el PAS y cliente sembrados por `support/datos.ts`; nunca credenciales ni clientes reales.
test.skip(process.env.E2E_MERCANTIL_REAL !== "1", "Pega contra Mercantil apidev: se activa con E2E_MERCANTIL_REAL=1.");

const TIEMPO_BUSQUEDA_MS = 15_000;
const TIEMPO_MAXIMO_HUB_MS = 60_000;
const ANCHOS_RESPONSIVE = [390, 768, 1024, 1440] as const;

test.beforeAll(async () => {
  await sembrar();
});

test.afterAll(async () => {
  await limpiar();
});

test.beforeEach(async ({ page }) => {
  if (process.env.E2E_ACCIONES) {
    await page.screencast.showActions({ position: "bottom", duration: 900, style: { title: "font-size: 18px" } });
  }
  await iniciarSesion(page);
});

async function iniciarSesion(page: Page) {
  await page.goto("/");
  await page.fill("input[name=email]", PAS_A);
  await page.fill("input[name=password]", PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL(/pendientes/);
}

async function llegarAFormulario(page: Page, patente = "AA000TS") {
  await page.goto("/cotizar");
  await page.getByText("Automotor").click();
  await page.waitForURL(/asegurado/);
  await page.getByText("Cliente existente").click();
  await page.waitForURL(/existente/);
  await page.locator("main a, main button").filter({ hasText: /Ana|Unoa/ }).first().click();
  await page.waitForURL(/cotizar\/vehiculo/);

  // La patente es el primer campo del formulario y no completa nada (ERP-334).
  await page.fill("input[name=patente]", patente);
  await expect(page.locator("input[name=anio]")).toBeVisible();
}

async function buscarYElegirPrimeraVersion(page: Page, anio: string, texto: string) {
  const campoVehiculo = page.locator("input[name=vehiculo]");
  // Limpia el texto anterior antes de cambiar el año para no clickear resultados viejos bajo E2E_SLOWMO.
  if (await campoVehiculo.isEnabled()) {
    await campoVehiculo.fill("");
  }
  await page.fill("input[name=anio]", anio);
  await campoVehiculo.fill(texto);

  const primeraOpcion = page.locator('[role="listbox"] button').first();
  await expect(primeraOpcion).toBeVisible({ timeout: TIEMPO_BUSQUEDA_MS });
  await primeraOpcion.click();
  await expect(page.getByRole("button", { name: "Cambiar vehículo" })).toBeVisible();
}

async function sinScrollHorizontal(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
  ).toBe(true);
}

async function completarYCotizar(page: Page) {
  await page.fill("input[name=codigoPostal]", "7000");
  await page.fill("input[name=localidad]", "Tandil");
  await page.selectOption("select[name=uso]", "particular");
  await page.getByRole("button", { name: "Calcular cotización" }).click();
  await page.waitForURL(/cotizar\/resultado/);

  await expect(page.getByRole("heading", { name: "Comparar primas" })).toBeVisible();

  const primas = page.getByText(/^\$ \d{1,3}(\.\d{3})*(,\d{2})?(?: \/ mes)?$/).filter({ visible: true });
  await expect(primas.first()).toBeVisible({ timeout: TIEMPO_MAXIMO_HUB_MS });
  expect(await primas.count()).toBeGreaterThanOrEqual(1);

  await expect(page.getByText("Ninguna compañía devolvió una cotización.")).toHaveCount(0);
  await expect(page.getByText("Ninguna compañía respondió")).toHaveCount(0);
  await expect(page.getByText(/sin conexión/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
}

test.describe("Buscador de vehículo conectado al catálogo y cotización real (ERP-333)", () => {
  test("«palio 1.4» con año 2007 lista versiones, elige una y cotiza planes reales sin esperar la suma de referencia (CA-16)", async ({
    page,
  }) => {
    await llegarAFormulario(page);
    await buscarYElegirPrimeraVersion(page, "2007", "palio 1.4");
    await completarYCotizar(page);
  });

  test("«Citroën C3» con año 2016 normaliza la tilde, encuentra versiones y cotiza planes reales (CA-17)", async ({
    page,
  }) => {
    await llegarAFormulario(page);
    await buscarYElegirPrimeraVersion(page, "2016", "Citroën C3");
    await completarYCotizar(page);
  });

  test("nombre largo de más de 30 caracteres se corta sin error 400, no scrollea en horizontal y cotiza planes reales (CA-17, CA-18)", async ({
    page,
  }) => {
    await llegarAFormulario(page);
    await buscarYElegirPrimeraVersion(page, "2014", "chevrolet agile ltz 1.4 5 puertas fullxx");

    for (const ancho of ANCHOS_RESPONSIVE) {
      await page.setViewportSize({ width: ancho, height: 900 });
      await sinScrollHorizontal(page);
    }

    await completarYCotizar(page);
  });
});
