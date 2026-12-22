import { expect, test, type Page } from "@playwright/test";
import { limpiar, PASSWORD, PAS_A, sembrar } from "./support/datos";

// ERP-330 (T-12): cotización real de punta a punta. El navegador llama a la Server Action, la acción al
// hub local (`supabase functions serve cotizar`) y el hub a la API de DESARROLLO de Mercantil (apidev).
//
// No corre por defecto: cada corrida REGISTRA una cotización de prueba en apidev (`guardar: true`) y necesita
// el hub servido con las variables MERCANTIL_*. Se activa a propósito:
//
//   supabase functions serve cotizar --env-file <archivo-con-MERCANTIL_*>      (en otra terminal)
//   E2E_MERCANTIL_REAL=1 npm run e2e -- cotizar-hub.spec.ts
//
// Para grabar el video legible: agregar `E2E_SLOWMO=700 E2E_ACCIONES=1 --timeout=240000`.
// Usa el PAS y el cliente de prueba sembrados y un vehículo de prueba; nunca datos reales.
test.skip(process.env.E2E_MERCANTIL_REAL !== "1", "Pega contra Mercantil apidev: se activa con E2E_MERCANTIL_REAL=1.");

// Vehículo con el que ERP-327 cotizó contra apidev. La patente no completa nada (ERP-334): el año y la
// versión se eligen en el buscador del catálogo (ERP-333).
const VEHICULO = { patente: "AA000TS", busqueda: "palio 1.4", anio: "2007" };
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
  await iniciarSesion(page);
});

async function iniciarSesion(page: Page) {
  await page.goto("/");
  await page.fill("input[name=email]", PAS_A);
  await page.fill("input[name=password]", PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL(/pendientes/);
}

async function cotizarElPalio(page: Page) {
  await page.goto("/cotizar");
  await page.getByText("Automotor").click();
  await page.waitForURL(/asegurado/);
  await page.getByText("Cliente existente").click();
  await page.waitForURL(/existente/);
  await page.locator("main a, main button").filter({ hasText: /Ana|Unoa/ }).first().click();
  await page.waitForURL(/cotizar\/vehiculo/);

  await page.fill("input[name=patente]", VEHICULO.patente);
  await page.fill("input[name=anio]", VEHICULO.anio);
  await page.locator("input[name=vehiculo]").fill(VEHICULO.busqueda);
  const primeraOpcion = page.locator('[role="listbox"] button').first();
  await expect(primeraOpcion).toBeVisible({ timeout: 15_000 });
  await primeraOpcion.click();
  await page.fill("input[name=codigoPostal]", "7000");
  await page.fill("input[name=localidad]", "Tandil");
  await page.selectOption("select[name=uso]", "particular");
  await page.getByRole("button", { name: "Calcular cotización" }).click();
  await page.waitForURL(/cotizar\/resultado/);
}

test.describe("cotización real contra Mercantil apidev (ERP-330)", () => {
  test("«Calcular cotización» muestra los planes reales de Mercantil", async ({ page }) => {
    await cotizarElPalio(page);

    // Mientras espera: la pantalla indica que consulta, no que falló.
    // La pantalla es «Comparar primas» desde ERP-104 y ya no repite el resumen del vehículo.
    await expect(page.getByRole("heading", { name: "Comparar primas" })).toBeVisible();
    await expect(page.getByText("Mercantil Andina")).toBeVisible();

    // Llegan planes con prima. Los importes de apidev cambian: se comprueba el formato, no el valor.
    // En escritorio se ve la tabla y en mobile las tarjetas: se cuentan solo los importes visibles.
    const primas = page.getByText(/^\$ \d{1,3}(\.\d{3})*(,\d{2})?(?: \/ mes)?$/).filter({ visible: true });
    await expect(primas.first()).toBeVisible({ timeout: TIEMPO_MAXIMO_HUB_MS });
    expect(await primas.count()).toBeGreaterThan(1);

    // No cae en ningún estado de falla.
    await expect(page.getByText("Ninguna compañía respondió")).toHaveCount(0);
    await expect(page.getByText(/sin conexión/i)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
  });
});
