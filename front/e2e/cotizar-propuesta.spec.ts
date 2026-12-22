import { expect, test, type Page } from "@playwright/test";
import { limpiar, PASSWORD, PAS_A, sembrar } from "./support/datos";

// ERP-95 (CU-13, rebanada A): resumen de la propuesta. Corre contra Supabase local con el PAS y los clientes de
// prueba de `support/datos.ts`.
//
// Llegar al resumen exige catálogo y precios (Edge Functions `vehiculos` y `cotizar`). Contra Mercantil apidev cada
// corrida REGISTRA una cotización de prueba, así que ese recorrido solo se activa a propósito, como `cotizar-hub.spec.ts`:
//
//   E2E_MERCANTIL_REAL=1 npm run e2e -- cotizar-propuesta.spec.ts
const SIN_PRECIOS = !process.env.E2E_MERCANTIL_REAL;
const MOTIVO_SIN_PRECIOS = "Necesita catálogo y precios: se activa con E2E_MERCANTIL_REAL=1.";
const TIEMPO_MAXIMO_HUB_MS = 60_000;

test.beforeAll(async () => {
  await sembrar();
});
test.afterAll(async () => {
  await limpiar();
});

test.beforeEach(async ({ page }) => {
  // Solo para grabar videos de evidencia: cursor y título de cada acción.
  if (process.env.E2E_ACCIONES) {
    await page.screencast.showActions({ position: "bottom", duration: 900, style: { title: "font-size: 18px" } });
  }
  await page.goto("/");
  await page.fill("input[name=email]", PAS_A);
  await page.fill("input[name=password]", PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL(/pendientes/);
});

async function elegirCliente(page: Page) {
  await page.goto("/cotizar");
  await page.getByText("Automotor").click();
  await page.waitForURL(/asegurado/);
  await page.getByText("Cliente existente").click();
  await page.waitForURL(/existente/);
  await page.locator("main a, main button").filter({ hasText: /Ana|Unoa/ }).first().click();
  await page.waitForURL(/cotizar\/vehiculo/);
}

// Navega sin recargar: una recarga pierde la cotización en memoria.
async function irSinRecargar(page: Page, ruta: string) {
  await page.evaluate((r) => (window as unknown as { next: { router: { push(r: string): void } } }).next.router.push(r), ruta);
}

async function sinScrollHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test.describe("entrar al resumen sin planes elegidos (CA-2)", () => {
  test("una entrada directa vuelve a elegir la cobertura", async ({ page }) => {
    await page.goto("/cotizar/propuesta");
    await page.waitForURL(/\/cotizar$/);
    await expect(page.getByRole("heading", { name: "Resumen de propuesta" })).toHaveCount(0);
  });

  test("con cliente y sin vehículo termina en la carga del vehículo", async ({ page }) => {
    await elegirCliente(page);
    await irSinRecargar(page, "/cotizar/propuesta");
    // El resumen manda a «Comparar primas», que sin vehículo manda a cargarlo.
    await expect(page.locator("input[name=patente]")).toBeVisible();
    await expect(page).toHaveURL(/cotizar\/vehiculo/);
    await expect(page.getByRole("heading", { name: "Resumen de propuesta" })).toHaveCount(0);
  });
});

test.describe("resumen con planes elegidos", () => {
  test.skip(SIN_PRECIOS, MOTIVO_SIN_PRECIOS);
  test.setTimeout(180_000);

  test("revisa, comenta, vuelve a elegir y corrige el vehículo sin perder el comentario (CA-1, CA-3, CA-11, CA-22)", async ({ page }) => {
    await elegirCliente(page);
    await page.fill("input[name=patente]", "AA000TS");
    await page.fill("input[name=anio]", "2007");
    await page.locator("input[name=vehiculo]").fill("palio 1.4");
    const version = page.locator('[role="listbox"] button').first();
    await expect(version).toBeVisible({ timeout: 15_000 });
    await version.click();
    await page.fill("input[name=codigoPostal]", "7000");
    await page.fill("input[name=localidad]", "Tandil");
    await page.getByRole("button", { name: "Calcular cotización" }).click();
    await page.waitForURL(/cotizar\/resultado/);

    const planes = page.getByRole("checkbox");
    await expect(planes.first()).toBeVisible({ timeout: TIEMPO_MAXIMO_HUB_MS });
    await planes.nth(0).click();
    await planes.nth(1).click();
    await page.getByRole("button", { name: "Armar propuesta" }).click();
    await page.waitForURL(/cotizar\/propuesta/);

    // A1. Los importes cambian: se comprueba el formato, no el valor.
    await expect(page.getByRole("heading", { name: "Resumen de propuesta" })).toBeVisible();
    await expect(page.getByText("Ana Unoa")).toBeVisible();
    await expect(page.getByText("Uso particular · CP 7000, Tandil")).toBeVisible();
    await expect(page.getByText("Opción destacada", { exact: true })).toHaveCount(1);
    await expect(page.getByText("Alternativa", { exact: true })).toHaveCount(1);
    await expect(page.getByText(/^Suma estimada: (\$ \d{1,3}(\.\d{3})*|No informada)$/)).toHaveCount(2);
    await expect(page.getByText(/^\$ \d{1,3}(\.\d{3})*(,\d{2})? \/ mes$/)).toHaveCount(2);
    await expect(page.getByText("0/500")).toBeVisible();
    await expect(page.getByRole("button", { name: "Generar PDF" })).toBeDisabled();
    await sinScrollHorizontal(page);

    // A3 y A2.
    const comentario = page.getByLabel("Comentario para el cliente (opcional)");
    await comentario.fill("x".repeat(501));
    await expect(page.getByText("Superaste el máximo de 500 caracteres. Acortá el comentario para generar el PDF.")).toBeVisible();
    await expect(comentario).toHaveAttribute("aria-invalid", "true");
    await sinScrollHorizontal(page);
    await comentario.fill("Te recomiendo la primera.");
    await expect(page.getByText("25/500")).toBeVisible();
    await expect(comentario).not.toHaveAttribute("aria-invalid", "true");

    // «Volver a elegir» conserva los planes marcados y, al volver, el comentario.
    await page.getByRole("link", { name: "‹ Volver a elegir" }).click();
    await page.waitForURL(/cotizar\/resultado/);
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(2);
    await page.getByRole("button", { name: "Armar propuesta" }).click();
    await expect(comentario).toHaveValue("Te recomiendo la primera.");

    // «Corregir datos» del vehículo abre el formulario con lo cargado.
    await page.getByRole("link", { name: "Corregir datos del vehículo" }).click();
    await page.waitForURL(/cotizar\/vehiculo/);
    await expect(page.locator("input[name=patente]")).toHaveValue("AA000TS");
    await irSinRecargar(page, "/cotizar/propuesta");
    await expect(comentario).toHaveValue("Te recomiendo la primera.");

    // «Corregir datos» del cliente abre los datos del asegurado.
    await page.getByRole("link", { name: "Corregir datos del cliente" }).click();
    await page.waitForURL(/cotizar\/asegurado/);
  });
});
