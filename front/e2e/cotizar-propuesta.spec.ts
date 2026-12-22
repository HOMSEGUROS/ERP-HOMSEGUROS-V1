import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { limpiar, PASSWORD, PAS_A, PAS_B, propuestasDe, sembrar } from "./support/datos";

// ERP-95 (CU-13): resumen de la propuesta, generación del PDF y propuesta generada. Corre contra Supabase local con
// el PAS y los clientes de prueba de `support/datos.ts`. El catálogo y los precios salen de `support/servidor-falso.mjs`.
//
// El resumen también se puede recorrer con precios de Mercantil apidev. Cada corrida REGISTRA cotizaciones de prueba:
//
//   E2E_MERCANTIL_REAL=1 npm run e2e -- cotizar-propuesta.spec.ts
const REAL = process.env.E2E_MERCANTIL_REAL === "1";
const MOTIVO_REAL = "Usa los precios fijos del servidor falso: corre sin E2E_MERCANTIL_REAL.";
const TIEMPO_MAXIMO_HUB_MS = 60_000;
const FALSO = "http://127.0.0.1:54399/falso";

const plan = (cobertura: string, prima: number) => ({
  proveedorId: "prov_mercantil_andina",
  prima,
  moneda: "ARS",
  cobertura,
  vigenciaDesde: "2026-12-22",
  vigenciaHasta: "2027-01-22",
  estimado: false,
});
const TERCEROS = "Terceros completo";
const RC = "Responsabilidad civil";
const TODO_RIESGO = "Todo riesgo con franquicia del 5 por ciento";
const PLANES = [plan(TERCEROS, 48900), plan(RC, 45300.505), plan(TODO_RIESGO, 91700)];

// Cambia lo que responde la compañía y pone la cuenta de consultas en cero.
async function compania(request: APIRequestContext, respuesta: { planes?: typeof PLANES; status?: number; demoraMs?: number } = {}) {
  await request.put(FALSO, { data: { planes: PLANES, ...respuesta } });
}
async function consultas(request: APIRequestContext): Promise<number> {
  return ((await (await request.get(FALSO)).json()) as { consultas: number }).consultas;
}

async function ingresar(page: Page, email: string) {
  await page.goto("/");
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL(/pendientes/);
}

test.afterAll(async () => {
  await limpiar();
});

// Cada prueba arranca sin propuestas guardadas.
test.beforeEach(async ({ page, request }) => {
  await sembrar();
  if (!REAL) await compania(request);
  // Solo para grabar videos de evidencia: cursor y título de cada acción.
  if (process.env.E2E_ACCIONES) {
    await page.screencast.showActions({ position: "bottom", duration: 900, style: { title: "font-size: 18px" } });
  }
  await ingresar(page, PAS_A);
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

// De «Datos del vehículo» al resumen, con los dos primeros planes marcados.
async function llegarAlResumen(page: Page) {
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
  await page.waitForURL(/cotizar\/propuesta$/);
  await expect(page.getByRole("heading", { name: "Resumen de propuesta" })).toBeVisible();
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
  test.setTimeout(180_000);

  test("revisa, comenta, vuelve a elegir y corrige el vehículo sin perder el comentario (CA-1, CA-3, CA-11, CA-22)", async ({ page }) => {
    await llegarAlResumen(page);

    // A1. Los importes cambian: se comprueba el formato, no el valor.
    await expect(page.getByRole("heading", { name: "Resumen de propuesta" })).toBeVisible();
    await expect(page.getByText("Ana Unoa")).toBeVisible();
    await expect(page.getByText("Uso particular · CP 7000, Tandil")).toBeVisible();
    await expect(page.getByText("Opción destacada", { exact: true })).toHaveCount(1);
    await expect(page.getByText("Alternativa", { exact: true })).toHaveCount(1);
    await expect(page.getByText(/^Suma estimada: (\$ \d{1,3}(\.\d{3})*|No informada)$/)).toHaveCount(2);
    await expect(page.getByText(/^\$ \d{1,3}(\.\d{3})*(,\d{2})? \/ mes$/)).toHaveCount(2);
    await expect(page.getByText("0/500")).toBeVisible();
    const generar = page.getByRole("button", { name: "Generar PDF" });
    await expect(generar).toBeEnabled();
    await sinScrollHorizontal(page);

    // A3 y A2.
    const comentario = page.getByLabel("Comentario para el cliente (opcional)");
    await comentario.fill("x".repeat(501));
    await expect(page.getByText("Superaste el máximo de 500 caracteres. Acortá el comentario para generar el PDF.")).toBeVisible();
    await expect(comentario).toHaveAttribute("aria-invalid", "true");
    await expect(generar).toBeDisabled();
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

test.describe("generar el PDF", () => {
  test.skip(REAL, MOTIVO_REAL);
  test.setTimeout(120_000);

  test("genera una sola vez, guarda la propuesta y abre su PDF (CA-4, CA-7, CA-8, CA-17)", async ({ page, request, browser }) => {
    await llegarAlResumen(page);
    await page.getByLabel("Comentario para el cliente (opcional)").fill("  Te recomiendo la primera.  ");
    await compania(request, { demoraMs: 1500 });

    // A4. El segundo toque llega con el botón ya deshabilitado.
    await page.getByRole("button", { name: "Generar PDF" }).dblclick();
    await expect(page.getByRole("button", { name: "Generando PDF…" })).toBeDisabled();
    await expect(page.getByRole("link", { name: "‹ Volver a elegir" })).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByRole("link", { name: "Corregir datos del cliente" })).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByRole("link", { name: "Corregir datos del vehículo" })).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByLabel("Comentario para el cliente (opcional)")).toBeDisabled();

    // B1.
    await page.waitForURL(/cotizar\/propuesta\/generada/);
    await expect(page.getByRole("heading", { name: "Propuesta generada" })).toBeVisible();
    await expect(page.getByText("La propuesta para Ana Unoa quedó guardada. Todavía no se envió.")).toBeVisible();
    await expect(page.getByText("2 opciones · destacada: Mercantil Andina")).toBeVisible();
    await expect(page.getByText("Propuesta Ana Unoa.pdf")).toBeVisible();
    await expect(page.getByRole("button", { name: "Enviar a Ana Unoa" })).toBeDisabled();
    await sinScrollHorizontal(page);
    expect(await consultas(request)).toBe(1);

    const guardado = await propuestasDe(PAS_A);
    expect(guardado.filas).toHaveLength(1);
    const [fila] = guardado.filas;
    expect(fila).toMatchObject({ estado: "generada", cliente_nombre: "Ana Unoa", comentario: "Te recomiendo la primera." });
    expect(fila.propuesta_opcion).toEqual([
      { prima: 45300.51, rotulo: "destacada", suma_estimada: 7524000 },
      { prima: 48900, rotulo: "alternativa", suma_estimada: 7524000 },
    ]);
    expect(guardado.pdfs).toEqual([fila.pdf_path]);
    expect(guardado.auditadas).toEqual([fila.id]);

    // «Ver PDF» abre otra pestaña y la ruta lleva al archivo guardado.
    const enlace = page.getByRole("link", { name: "Ver PDF" });
    await expect(enlace).toHaveAttribute("href", `/propuestas/${fila.id}/pdf`);
    const pestania = page.waitForEvent("popup");
    await enlace.click();
    await (await pestania).close();
    const ruta = await page.request.get(`/propuestas/${fila.id}/pdf`, { maxRedirects: 0 });
    expect(ruta.status()).toBe(302);
    const pdf = await request.get(ruta.headers().location);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    // Se muestra en la pestaña y no se descarga.
    expect(pdf.headers()["content-disposition"] ?? "inline").not.toContain("attachment");
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

    // Otro PAS no la puede abrir.
    const otro = await browser.newContext();
    const paginaOtro = await otro.newPage();
    await ingresar(paginaOtro, PAS_B);
    expect((await paginaOtro.request.get(`/propuestas/${fila.id}/pdf`, { maxRedirects: 0 })).status()).toBe(404);
    await otro.close();

    await page.getByRole("link", { name: "Volver al inicio" }).click();
    await page.waitForURL(/pendientes/);
  });

  test("generar otra vez reemplaza a la anterior de la misma cotización (CA-12)", async ({ page }) => {
    await llegarAlResumen(page);
    await page.getByRole("button", { name: "Generar PDF" }).click();
    await page.waitForURL(/generada/);
    await page.goBack();
    await page.getByRole("button", { name: "Generar PDF" }).click();
    await page.waitForURL(/generada/);
    await expect(page.getByRole("heading", { name: "Propuesta generada" })).toBeVisible();

    const { filas, pdfs } = await propuestasDe(PAS_A);
    expect(filas.map((f) => f.estado)).toEqual(["reemplazada", "generada"]);
    expect(new Set(filas.map((f) => f.cotizacion_id)).size).toBe(1);
    expect(pdfs).toHaveLength(2);
  });

  test("si vuelve atrás mientras genera y cambia algo, la última propuesta es la última pedida (RN-8, RN-15)", async ({ page, request }) => {
    await llegarAlResumen(page);
    const comentario = page.getByLabel("Comentario para el cliente (opcional)");
    await comentario.fill("Viejo");
    await compania(request, { demoraMs: 4000 });
    await page.getByRole("button", { name: "Generar PDF" }).click();
    await expect(page.getByRole("button", { name: "Generando PDF…" })).toBeDisabled();

    await page.goBack();
    await page.waitForURL(/cotizar\/resultado/);
    await page.getByRole("button", { name: "Armar propuesta" }).click();
    await page.waitForURL(/cotizar\/propuesta$/);
    await comentario.fill("Nuevo");
    await page.getByRole("button", { name: "Generar PDF" }).click();
    await page.waitForURL(/generada/);

    const { filas } = await propuestasDe(PAS_A);
    expect(filas.map((f) => [f.estado, f.comentario])).toEqual([
      ["reemplazada", "Viejo"],
      ["generada", "Nuevo"],
    ]);
    expect(new Set(filas.map((f) => f.cotizacion_id)).size).toBe(1);
  });

  test("si los precios cambiaron avisa, no guarda nada y genera con los nuevos (CA-10)", async ({ page, request }) => {
    await llegarAlResumen(page);
    // El que era más caro pasa a ser la destacada. La respuesta llega en otro orden.
    await compania(request, { planes: [plan(TODO_RIESGO, 91700), plan(RC, 47100), plan(TERCEROS, 46800)] });
    await page.getByRole("button", { name: "Generar PDF" }).click();

    const aviso = page.getByRole("alert").filter({ hasText: "Los precios cambiaron" });
    await expect(aviso).toBeVisible();
    await expect(aviso).toBeInViewport();
    await expect(aviso).toContainText("Los precios cambiaron. Revisalos y volvé a generar el PDF.");
    await expect(aviso).toContainText("Mercantil Andina · Terceros completo: antes $ 48.900, ahora $ 46.800");
    await expect(aviso).toContainText("Mercantil Andina · Responsabilidad civil: antes $ 45.300,51, ahora $ 47.100");
    await expect(page.getByText("$ 46.800 / mes")).toBeVisible();
    await expect(page.getByText("$ 47.100 / mes")).toBeVisible();
    await expect(page.getByText("$ 91.700 / mes")).toHaveCount(0);
    await sinScrollHorizontal(page);
    expect(await propuestasDe(PAS_A)).toEqual({ filas: [], pdfs: [], auditadas: [] });

    await page.getByRole("button", { name: "Generar PDF" }).click();
    await page.waitForURL(/generada/);
    const { filas } = await propuestasDe(PAS_A);
    expect(filas[0].propuesta_opcion.map((o) => o.prima)).toEqual([46800, 47100]);
  });

  test("un plan que ya no viene sale de la propuesta, y sin ninguno vuelve a comparar (CA-10)", async ({ page, request }) => {
    await llegarAlResumen(page);
    await compania(request, { planes: [plan(TERCEROS, 48900)] });
    await page.getByRole("button", { name: "Generar PDF" }).click();
    await expect(page.getByText("Mercantil Andina · Responsabilidad civil: ya no está disponible")).toBeVisible();
    await expect(page.getByText("Opción destacada", { exact: true })).toHaveCount(1);
    await expect(page.getByText("Alternativa", { exact: true })).toHaveCount(0);

    await compania(request, { planes: [plan(TODO_RIESGO, 91700)] });
    await page.getByRole("button", { name: "Generar PDF" }).click();
    await page.waitForURL(/cotizar\/resultado/);
    expect((await propuestasDe(PAS_A)).filas).toEqual([]);
  });

  test("si la compañía no responde avisa, conserva el comentario y «Reintentar» genera (CA-6)", async ({ page, request }) => {
    await llegarAlResumen(page);
    const comentario = page.getByLabel("Comentario para el cliente (opcional)");
    await comentario.fill("Te recomiendo la primera.");
    await compania(request, { status: 500 });
    await page.getByRole("button", { name: "Generar PDF" }).click();

    await expect(page.getByText("No pudimos generar el PDF. No se guardó ninguna propuesta.")).toBeInViewport();
    await expect(comentario).toHaveValue("Te recomiendo la primera.");
    await sinScrollHorizontal(page);
    expect(await propuestasDe(PAS_A)).toEqual({ filas: [], pdfs: [], auditadas: [] });

    await compania(request);
    await page.getByRole("button", { name: "Reintentar" }).click();
    await page.waitForURL(/generada/);
    expect((await propuestasDe(PAS_A)).filas).toHaveLength(1);
  });
});
