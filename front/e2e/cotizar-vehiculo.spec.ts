import { expect, test, type Page } from "@playwright/test";
import { DNI_COMPARTIDO, limpiar, PASSWORD, PAS_A, sembrar } from "./support/datos";

// ERP-101 (CU-17): cargar el riesgo de Automotor. Corre contra Supabase local con
// el PAS de prueba y sus clientes sembrados por `support/datos.ts` (solo datos de
// prueba; ver supabase/README.md). Desde que «Cliente existente» lee de la base
// (ERP-89, ClientesRepoSupabase), ya no hay clientes de ejemplo en memoria.
const EMAIL = PAS_A;
// Clientes del PAS A sembrados: Ana Unoa y Bruno Unob.
const CLIENTE = /Ana|Unoa/;
const OTRO_CLIENTE = /Bruno|Unob/;

test.beforeAll(async () => {
  await sembrar();
});
test.afterAll(async () => {
  await limpiar();
});

async function iniciarSesion(page: Page) {
  await page.goto("/");
  await page.fill("input[name=email]", EMAIL);
  await page.fill("input[name=password]", PASSWORD);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL(/pendientes/);
}

async function irAElegirCliente(page: Page) {
  await page.goto("/cotizar");
  await page.getByText("Automotor").click();
  await page.waitForURL(/asegurado/);
}

async function elegirClienteExistente(page: Page, nombre: RegExp) {
  await page.getByText("Cliente existente").click();
  await page.waitForURL(/existente/);
  await page.locator("main a, main button").filter({ hasText: nombre }).first().click();
  await page.waitForURL(/cotizar\/vehiculo/);
}

// Llega a la pantalla del vehículo por el camino del PAS: ramo, cliente existente.
async function llegarConClienteElegido(page: Page, nombre = CLIENTE) {
  await irAElegirCliente(page);
  await elegirClienteExistente(page, nombre);
}

async function sinScrollHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test.describe("Cargar el riesgo de Automotor (ERP-101)", () => {
  test.beforeEach(async ({ page }) => {
    // Solo para grabar videos de evidencia: cursor y título de cada acción.
    if (process.env.E2E_ACCIONES) {
      await page.screencast.showActions({ position: "bottom", duration: 900, style: { title: "font-size: 18px" } });
    }
    await iniciarSesion(page);
  });

  test("sin cliente vuelve a «Datos del asegurado» (CA-1)", async ({ page }) => {
    await page.goto("/cotizar");
    await page.getByText("Automotor").click();
    await page.waitForURL(/asegurado/);
    await page.evaluate(() => (window as unknown as { next: { router: { push(r: string): void } } }).next.router.push("/cotizar/vehiculo"));
    await page.waitForURL(/cotizar\/asegurado/);
  });

  test("patente inválida marca el campo y conserva lo escrito (CA-2)", async ({ page }) => {
    await llegarConClienteElegido(page);
    await page.fill("input[name=patente]", "ab12c");
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByText("La patente no tiene un formato válido")).toBeVisible();
    await expect(page.locator("input[name=patente]")).toHaveValue("ab12c");
    await expect(page.locator("input[name=patente]")).toHaveAttribute("aria-invalid", "true");
    await sinScrollHorizontal(page);
  });

  test("patente válida precarga marca, modelo y año (CA-3)", async ({ page }) => {
    await llegarConClienteElegido(page);
    await page.fill("input[name=patente]", "aa111aa");
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.locator("input[name=marca]")).toHaveValue("Chevrolet");
    await expect(page.locator("input[name=modelo]")).toHaveValue("Onix 1.2 LT");
    await expect(page.locator("input[name=anio]")).toHaveValue("2021");
    await expect(page.locator("select[name=uso]")).toHaveValue("particular");
    await expect(page.locator("input[name=gnc]")).not.toBeChecked();
    await expect(page.locator("input[name=ceroKm]")).not.toBeChecked();
    await sinScrollHorizontal(page);
  });

  test("datos inválidos marcan todos los errores a la vez (CA-5 a CA-9)", async ({ page }) => {
    await llegarConClienteElegido(page);
    await page.fill("input[name=patente]", "aa111aa");
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.fill("input[name=marca]", "");
    await page.fill("input[name=modelo]", "");
    await page.fill("input[name=anio]", "1975");
    await page.fill("input[name=codigoPostal]", "123");
    await page.fill("input[name=sumaAsegurada]", "50000");
    await page.getByRole("button", { name: "Calcular cotización" }).click();
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(6);
    await expect(page.getByText("El código postal debe tener 4 números")).toBeVisible();
    await expect(page.getByText("La suma asegurada mínima es $100.000")).toBeVisible();
    await expect(page).toHaveURL(/cotizar\/vehiculo/);
  });

  // El decodificador de ejemplo devuelve siempre Chevrolet Onix 1.2 LT 2021.
  async function cargarYCorregir(page: Page) {
    await llegarConClienteElegido(page);
    await page.fill("input[name=patente]", "aa111aa");
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.fill("input[name=marca]", "Chevrolet Argentina");
    await page.fill("input[name=modelo]", "Onix Plus");
    await page.fill("input[name=anio]", "2022");
    await page.fill("input[name=codigoPostal]", "1425");
    await page.fill("input[name=localidad]", "Tandil");
    await page.fill("input[name=sumaAsegurada]", "1500000");
    await page.selectOption("select[name=uso]", "comercial");
    await page.locator("label:has-text('GNC')").click();
    await page.locator("label:has-text('0 km')").click();
  }

  test("cambiar a otra patente pisa marca, modelo y año con lo decodificado y conserva lo demás (CA-12)", async ({ page }) => {
    await cargarYCorregir(page);
    await page.getByRole("button", { name: "Cambiar patente" }).click();
    // Vuelve a la etapa 1 con la patente actual escrita.
    await expect(page.locator("input[name=patente]")).toHaveValue("AA111AA");
    await page.fill("input[name=patente]", "ab123cd");
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByText("AB123CD", { exact: true })).toBeVisible();
    await expect(page.locator("input[name=marca]")).toHaveValue("Chevrolet");
    await expect(page.locator("input[name=modelo]")).toHaveValue("Onix 1.2 LT");
    await expect(page.locator("input[name=anio]")).toHaveValue("2021");
    await expect(page.locator("input[name=codigoPostal]")).toHaveValue("1425");
    await expect(page.locator("input[name=localidad]")).toHaveValue("Tandil");
    await expect(page.locator("input[name=sumaAsegurada]")).toHaveValue("1500000");
    await expect(page.locator("select[name=uso]")).toHaveValue("comercial");
    await expect(page.locator("input[name=gnc]")).toBeChecked();
    await expect(page.locator("input[name=ceroKm]")).toBeChecked();
    await sinScrollHorizontal(page);
  });

  test("confirmar la misma patente conserva lo corregido (CA-12)", async ({ page }) => {
    await cargarYCorregir(page);
    await page.getByRole("button", { name: "Cambiar patente" }).click();
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByText("AA111AA", { exact: true })).toBeVisible();
    await expect(page.locator("input[name=marca]")).toHaveValue("Chevrolet Argentina");
    await expect(page.locator("input[name=modelo]")).toHaveValue("Onix Plus");
    await expect(page.locator("input[name=anio]")).toHaveValue("2022");
    await expect(page.locator("input[name=codigoPostal]")).toHaveValue("1425");
    await expect(page.locator("input[name=localidad]")).toHaveValue("Tandil");
  });

  test("una patente inválida al cambiar marca el error y no pierde lo cargado (CA-12, CA-2)", async ({ page }) => {
    await cargarYCorregir(page);
    await page.getByRole("button", { name: "Cambiar patente" }).click();
    await page.fill("input[name=patente]", "ab12c");
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByText("La patente no tiene un formato válido")).toBeVisible();
    // Se vuelve a confirmar la patente original: sigue todo lo corregido.
    await page.fill("input[name=patente]", "aa111aa");
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.locator("input[name=marca]")).toHaveValue("Chevrolet Argentina");
    await expect(page.locator("input[name=codigoPostal]")).toHaveValue("1425");
    await expect(page.locator("input[name=localidad]")).toHaveValue("Tandil");
    await expect(page.locator("input[name=sumaAsegurada]")).toHaveValue("1500000");
  });

  test("datos válidos navegan una sola vez aun con doble clic y consultan una sola vez (CA-10, ERP-330)", async ({ page }) => {
    await llegarConClienteElegido(page);
    await page.fill("input[name=patente]", "aa111aa");
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.fill("input[name=codigoPostal]", "1425");
    await page.fill("input[name=localidad]", "Tandil");
    await page.fill("input[name=sumaAsegurada]", "1500000");
    // La consulta a las compañías sale de la pantalla del resultado como una Server Action (un POST a la
    // misma ruta); el botón no consulta nada (RN-7). Cada consulta registra una cotización real, así que
    // un doble clic no puede producir dos.
    const consultas: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.headers()["next-action"]) consultas.push(new URL(r.url()).pathname);
    });
    await page.getByRole("button", { name: "Calcular cotización" }).dblclick();
    await page.waitForURL(/cotizar\/resultado/);
    // Sin hub, la consulta termina en un estado de falla con «Reintentar».
    await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible({ timeout: 45_000 });
    expect(consultas).toEqual(["/cotizar/resultado"]);
  });

  test.describe("conexión con el flujo de cotizar (CA-15)", () => {
    test("un cliente existente de la lista lleva a cargar el vehículo", async ({ page }) => {
      await llegarConClienteElegido(page);
      await expect(page.getByRole("heading", { name: "Cargá el vehículo" })).toBeVisible();
    });

    test("«Cotizar ahora» con un cliente nuevo lleva a cargar el vehículo", async ({ page }) => {
      await irAElegirCliente(page);
      await page.getByText("Nuevo cliente").click();
      await page.waitForURL(/nuevo/);
      await page.selectOption("select[name=tipoDocumento]", "DNI");
      await page.fill("input[name=numeroDocumento]", "40111222");
      await page.fill("input[name=nombre]", "Ana");
      await page.fill("input[name=apellido]", "Prueba");
      await page.fill("input[name=email]", "ana.prueba@ejemplo.com");
      await page.fill("input[name=telefono]", "1155550000");
      await page.getByRole("button", { name: "Cotizar ahora" }).click();
      await page.waitForURL(/cotizar\/vehiculo/);
      await expect(page.getByRole("heading", { name: "Cargá el vehículo" })).toBeVisible();
    });

    test("«Usar este cliente» con un documento ya cargado lleva a cargar el vehículo", async ({ page }) => {
      await irAElegirCliente(page);
      await page.getByText("Nuevo cliente").click();
      await page.waitForURL(/nuevo/);
      await page.selectOption("select[name=tipoDocumento]", "DNI");
      await page.fill("input[name=numeroDocumento]", DNI_COMPARTIDO);
      await page.fill("input[name=nombre]", "Otro");
      await page.fill("input[name=apellido]", "Nombre");
      await page.fill("input[name=email]", "otro@ejemplo.com");
      await page.fill("input[name=telefono]", "1155550000");
      await page.getByRole("button", { name: "Cotizar ahora" }).click();
      await page.getByRole("button", { name: "Usar este cliente" }).click();
      await page.waitForURL(/cotizar\/vehiculo/);
      await expect(page.getByRole("heading", { name: "Cargá el vehículo" })).toBeVisible();
    });

    test("«Confirmar cliente» de un cliente ya elegido lleva a cargar el vehículo (CA-11)", async ({ page }) => {
      await llegarConClienteElegido(page);
      // «Volver» conserva el cliente y lo muestra para confirmar.
      await page.getByRole("button", { name: "Volver" }).click();
      await page.waitForURL(/cotizar\/asegurado/);
      await expect(page.getByText("Ana Unoa")).toBeVisible();
      await page.getByRole("button", { name: "Confirmar cliente" }).click();
      await page.waitForURL(/cotizar\/vehiculo/);
    });
  });

  test.describe("pantalla del resultado (CA-14, CA-16, CA-17)", () => {
    async function cargarVehiculoCompleto(page: Page) {
      await page.fill("input[name=patente]", "aa111aa");
      await page.getByRole("button", { name: "Continuar" }).click();
      await page.fill("input[name=codigoPostal]", "1425");
      await page.fill("input[name=localidad]", "Tandil");
      await page.fill("input[name=sumaAsegurada]", "1500000");
      await page.selectOption("select[name=uso]", "comercial");
      await page.locator("label:has-text('GNC')").click();
    }

    // ERP-104: la pantalla es «Comparar primas». Sin hub local la consulta falla y se ve «Ninguna cotiza» (CA-7).
    // Cada consulta es una Server Action: una al entrar y una por «Reintentar» (CA-1, CA-3, CA-14).
    test("«Comparar primas» sin hub muestra «Ninguna cotiza» y «Reintentar» consulta una sola vez (ERP-104)", async ({ page }) => {
      await llegarConClienteElegido(page);
      await cargarVehiculoCompleto(page);
      const consultas: string[] = [];
      page.on("request", (r) => {
        if (r.method() === "POST" && r.headers()["next-action"]) consultas.push(new URL(r.url()).pathname);
      });
      await page.getByRole("button", { name: "Calcular cotización" }).click();
      await page.waitForURL(/cotizar\/resultado/);
      await expect(page.getByRole("heading", { name: "Comparar primas" })).toBeVisible();
      const ninguna = page.getByText("Ninguna compañía devolvió una cotización.");
      await expect(ninguna).toBeVisible({ timeout: 45_000 });
      await expect(page.getByText("Mercantil Andina")).toBeVisible();
      await expect(page.getByRole("button", { name: "Armar propuesta" })).toBeDisabled();
      expect(consultas).toEqual(["/cotizar/resultado"]);
      // Sin hub la falla vuelve enseguida: se espera la respuesta de la consulta nueva, no el «Cargando» intermedio.
      const reintento = page.waitForResponse((r) => r.request().method() === "POST" && !!r.request().headers()["next-action"], { timeout: 45_000 });
      await page.getByRole("button", { name: "Reintentar" }).click();
      await reintento;
      await expect(ninguna).toBeVisible();
      expect(consultas).toEqual(["/cotizar/resultado", "/cotizar/resultado"]);
    });

    // ERP-104 CA-11, RN-11 y CA-9: «Volver» abre el formulario con los datos; el resultado queda hasta «Calcular cotización»,
    // que consulta de nuevo con el vehículo corregido (SUP-15). Cada consulta es una Server Action, como en el test de arriba.
    test("«‹ Volver» abre el formulario con los datos y «Calcular cotización» consulta de nuevo (ERP-104)", async ({ page }) => {
      await llegarConClienteElegido(page);
      await cargarVehiculoCompleto(page);
      const consultas: string[] = [];
      page.on("request", (r) => {
        if (r.method() === "POST" && r.headers()["next-action"]) consultas.push(r.postData() ?? "");
      });
      await page.getByRole("button", { name: "Calcular cotización" }).click();
      await page.waitForURL(/cotizar\/resultado/);
      await expect(page.getByText("Ninguna compañía devolvió una cotización.")).toBeVisible({ timeout: 45_000 });
      expect(consultas).toHaveLength(1);

      await page.getByRole("link", { name: "‹ Volver" }).click();
      await page.waitForURL(/cotizar\/vehiculo/);
      await expect(page.getByRole("heading", { name: "Cargá el vehículo" })).toBeVisible();
      await expect(page.getByText("AA111AA", { exact: true })).toBeVisible();
      await expect(page.locator("input[name=marca]")).toHaveValue("Chevrolet");
      await expect(page.locator("input[name=modelo]")).toHaveValue("Onix 1.2 LT");
      await expect(page.locator("input[name=anio]")).toHaveValue("2021");
      await expect(page.locator("input[name=codigoPostal]")).toHaveValue("1425");
      await expect(page.locator("input[name=localidad]")).toHaveValue("Tandil");
      await expect(page.locator("input[name=sumaAsegurada]")).toHaveValue("1500000");
      await expect(page.locator("select[name=uso]")).toHaveValue("comercial");
      await expect(page.locator("input[name=gnc]")).toBeChecked();
      await expect(page.locator("input[name=ceroKm]")).not.toBeChecked();
      // Volver no consulta.
      expect(consultas).toHaveLength(1);

      await page.fill("input[name=codigoPostal]", "7000");
      const nueva = page.waitForResponse((r) => r.request().method() === "POST" && !!r.request().headers()["next-action"], { timeout: 45_000 });
      await page.getByRole("button", { name: "Calcular cotización" }).click();
      await page.waitForURL(/cotizar\/resultado/);
      await nueva;
      await expect(page.getByText("Ninguna compañía devolvió una cotización.")).toBeVisible();
      // Una sola consulta nueva, con el código postal corregido.
      expect(consultas).toHaveLength(2);
      expect(consultas[0]).toContain("1425");
      expect(consultas[1]).toContain("7000");
      expect(consultas[1]).not.toContain("1425");
    });

    test("los datos no se guardan en el navegador y recargar los pierde (CA-17)", async ({ page }) => {
      await llegarConClienteElegido(page);
      await cargarVehiculoCompleto(page);
      await page.getByRole("button", { name: "Calcular cotización" }).click();
      await page.waitForURL(/cotizar\/resultado/);
      const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie);
      expect(guardado).not.toContain("AA111AA");
      expect(guardado).not.toContain("1500000");
      await page.reload();
      await expect(page).toHaveURL(/\/cotizar\/?$/);
    });

    test("elegir otro cliente borra el vehículo cargado (CA-14)", async ({ page }) => {
      await llegarConClienteElegido(page);
      await cargarVehiculoCompleto(page);
      await page.getByRole("button", { name: "Calcular cotización" }).click();
      await page.waitForURL(/cotizar\/resultado/);
      // «‹ Volver» abre el formulario con el vehículo (ERP-104 RN-11); su «Volver» lleva a «Datos del asegurado»
      // con el cliente y descarta el vehículo.
      await page.getByRole("link", { name: "‹ Volver" }).click();
      await page.waitForURL(/cotizar\/vehiculo/);
      await page.getByRole("button", { name: "Volver" }).click();
      await page.waitForURL(/cotizar\/asegurado/);
      await expect(page.getByRole("heading", { name: "Datos del asegurado" })).toBeVisible();
      await expect(page.getByText("Ana Unoa")).toBeVisible();
      await page.getByRole("button", { name: "Elegir otro cliente" }).click();
      await elegirClienteExistente(page, OTRO_CLIENTE);
      await expect(page.locator("input[name=patente]")).toHaveValue("");
      // Sin vehículo cargado el resultado no se muestra: vuelve a pedirlo.
      await page.evaluate(() => (window as unknown as { next: { router: { push(r: string): void } } }).next.router.push("/cotizar/resultado"));
      await expect(page).toHaveURL(/cotizar\/vehiculo/);
    });

    test("no scrollea en horizontal y el menú lateral aparece desde 1024 px (CA-16)", async ({ page }) => {
      await llegarConClienteElegido(page);
      await cargarVehiculoCompleto(page);
      for (const ancho of [390, 768, 1024, 1440]) {
        await page.setViewportSize({ width: ancho, height: 900 });
        await sinScrollHorizontal(page);
        await expect(page.locator("aside")).toBeVisible({ visible: ancho >= 1024 });
      }
      await page.getByRole("button", { name: "Calcular cotización" }).click();
      await page.waitForURL(/cotizar\/resultado/);
      for (const ancho of [390, 768, 1024, 1440]) {
        await page.setViewportSize({ width: ancho, height: 900 });
        await sinScrollHorizontal(page);
        await expect(page.locator("aside")).toBeVisible({ visible: ancho >= 1024 });
      }
    });
  });
});
