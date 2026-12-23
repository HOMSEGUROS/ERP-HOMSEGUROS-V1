import { prepararHub } from "./support/hub-automotor";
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
const sintetico = process.env.E2E_MERCANTIL_REAL !== "1";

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

async function cotizarElPalio(page: Page, dni?: string) {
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
  if (dni) await page.fill("input[name=dniConductor]", dni);
  await page.selectOption("select[name=uso]", "particular");
  await page.getByRole("button", { name: "Calcular cotización" }).click();
  await page.waitForURL(/cotizar\/resultado/);
}

test.describe("cotización real contra Mercantil apidev (ERP-330)", () => {
  test.skip(sintetico, "Solo apidev con autorización.");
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

test.describe("ERP-342 · hub sintético", () => {
  test.skip(!sintetico, "Solo con transporte local.");

  test("fallo del hub y reintento desde el teclado", async ({ page }) => {
    await prepararHub(page.request, "1234567", 503);
    await cotizarElPalio(page, "1234567");
    const reintentar = page.getByRole("button", { name: "Reintentar" });
    await expect(reintentar).toHaveCount(2);
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await reintentar.first().press("Enter");
    await expect(page.getByText("Cargando", { exact: true })).toHaveCount(2);
    await expect(reintentar).toHaveCount(2);
  });

  test("al volver a un resultado caducado se renuevan las dos compañías", async ({ page }) => {
    await prepararHub(page.request, "12345678");
    const ahora = Date.now();
    await page.clock.setFixedTime(ahora);
    await cotizarElPalio(page, "12345678");
    const listos = page.getByText("Listo", { exact: true });
    await expect(listos).toHaveCount(2);
    await page.goBack();
    await page.waitForURL(/cotizar\/vehiculo/);
    await page.clock.setFixedTime(ahora + 31 * 60_000);
    await page.goForward();
    await expect(page.getByText(/Los precios caducaron/)).toBeVisible();
    await expect(listos).toHaveCount(2);
  });
});
