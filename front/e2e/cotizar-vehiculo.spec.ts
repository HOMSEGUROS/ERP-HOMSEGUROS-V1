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

const TIEMPO_BUSQUEDA_MS = 15_000;
// Elegir una versión exige el catálogo de Mercantil (Edge Function `vehiculos`): solo corre con apidev.
const REQUIERE_CATALOGO = !process.env.E2E_MERCANTIL_REAL;
const MOTIVO_CATALOGO = "Necesita el catálogo de Mercantil apidev: se activa con E2E_MERCANTIL_REAL=1.";

// Año, buscador y primera versión de la lista (ERP-333). La patente no completa nada (ERP-334).
async function elegirVersion(page: Page, anio: string, texto: string) {
  await page.fill("input[name=anio]", anio);
  await page.locator("input[name=vehiculo]").fill(texto);
  const primeraOpcion = page.locator('[role="listbox"] button').first();
  await expect(primeraOpcion).toBeVisible({ timeout: TIEMPO_BUSQUEDA_MS });
  await primeraOpcion.click();
  await expect(page.getByRole("button", { name: "Cambiar vehículo" })).toBeVisible();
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

  test("patente inválida marca el campo y conserva lo escrito (CA-4)", async ({ page }) => {
    await llegarConClienteElegido(page);
    await page.fill("input[name=patente]", "ab12c");
    await page.getByRole("button", { name: "Calcular cotización" }).click();
    await expect(page.getByText("La patente no tiene un formato válido")).toBeVisible();
    await expect(page.locator("input[name=patente]")).toHaveValue("ab12c");
    await expect(page.locator("input[name=patente]")).toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL(/cotizar\/vehiculo/);
    await sinScrollHorizontal(page);
  });

  test("la pantalla es una sola etapa: patente primero, sin «Continuar» ni «Cambiar patente» (CA-2, CA-3)", async ({ page }) => {
    await llegarConClienteElegido(page);
    await expect(page.getByRole("button", { name: "Continuar" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Cambiar patente" })).toHaveCount(0);
    const nombres = await page.locator("form [name]").evaluateAll((els) => els.map((e) => e.getAttribute("name")));
    expect(nombres).toEqual(["patente", "anio", "vehiculo", "uso", "gnc", "ceroKm", "codigoPostal", "localidad", "dniConductor"]);
    await sinScrollHorizontal(page);
  });

  test("una patente válida no completa ningún dato del vehículo (CA-1)", async ({ page }) => {
    await llegarConClienteElegido(page);
    await page.fill("input[name=patente]", "aa111aa");
    // Sin esperas: la patente no dispara ninguna consulta, así que no hay nada que aparezca después.
    await page.locator("input[name=anio]").focus();
    await expect(page.locator("input[name=anio]")).toHaveValue("");
    await expect(page.locator("input[name=vehiculo]")).toHaveValue("");
    await expect(page.locator("input[name=vehiculo]")).toBeDisabled();
    await expect(page.getByText("Primero ingresá el año")).toBeVisible();
    await expect(page.locator("input[name=codigoPostal]")).toHaveValue("");
    await expect(page.locator("input[name=localidad]")).toHaveValue("");
    await expect(page.locator("select[name=uso]")).toHaveValue("particular");
    await expect(page.locator("input[name=gnc]")).not.toBeChecked();
    await expect(page.locator("input[name=ceroKm]")).not.toBeChecked();
    await sinScrollHorizontal(page);
  });

  test("el formulario no scrollea en horizontal y el menú lateral aparece desde 1024 px (CA-10)", async ({ page }) => {
    await llegarConClienteElegido(page);
    await page.fill("input[name=patente]", "aa111aa");
    for (const ancho of [390, 768, 1024, 1440]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      await sinScrollHorizontal(page);
      await expect(page.locator("aside")).toBeVisible({ visible: ancho >= 1024 });
    }
  });

  test("datos inválidos marcan todos los errores a la vez (CA-4)", async ({ page }) => {
    await llegarConClienteElegido(page);
    await page.fill("input[name=patente]", "ab12c");
    await page.fill("input[name=anio]", "1975");
    await page.fill("input[name=codigoPostal]", "123");
    await page.getByRole("button", { name: "Calcular cotización" }).click();
    // Patente, año, vehículo, código postal y localidad.
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(5);
    await expect(page.getByText("La patente no tiene un formato válido")).toBeVisible();
    await expect(page.getByText("Elegí un vehículo de la lista")).toBeVisible();
    await expect(page.getByText("El código postal debe tener 4 números")).toBeVisible();
    await expect(page).toHaveURL(/cotizar\/vehiculo/);
  });

  test("editar la patente no cambia ningún otro dato (CA-5)", async ({ page }) => {
    await llegarConClienteElegido(page);
    await page.fill("input[name=patente]", "aa111aa");
    await page.fill("input[name=anio]", "2007");
    await page.fill("input[name=codigoPostal]", "1425");
    await page.fill("input[name=localidad]", "Tandil");
    await page.selectOption("select[name=uso]", "comercial");
    await page.locator("label:has-text('GNC')").click();
    await page.locator("label:has-text('0 km')").click();

    await page.fill("input[name=patente]", "ab123cd");

    await expect(page.locator("input[name=patente]")).toHaveValue("ab123cd");
    await expect(page.locator("input[name=anio]")).toHaveValue("2007");
    await expect(page.locator("input[name=codigoPostal]")).toHaveValue("1425");
    await expect(page.locator("input[name=localidad]")).toHaveValue("Tandil");
    await expect(page.locator("select[name=uso]")).toHaveValue("comercial");
    await expect(page.locator("input[name=gnc]")).toBeChecked();
    await expect(page.locator("input[name=ceroKm]")).toBeChecked();
    await sinScrollHorizontal(page);
  });

  // Desde acá hace falta elegir una versión del catálogo (ERP-333, CA-10): sin ella «Calcular cotización» no avanza.
  test.describe("con una versión elegida del catálogo", () => {
    test.skip(REQUIERE_CATALOGO, MOTIVO_CATALOGO);

    test("datos válidos navegan una sola vez aun con doble clic y consultan una sola vez (CA-6, ERP-330)", async ({ page }) => {
      await llegarConClienteElegido(page);
      await page.fill("input[name=patente]", "aa111aa");
      await elegirVersion(page, "2007", "palio 1.4");
      await page.fill("input[name=codigoPostal]", "1425");
      await page.fill("input[name=localidad]", "Tandil");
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
    // Estos tests eligen una versión del catálogo: solo corren con Mercantil apidev.
    test.skip(REQUIERE_CATALOGO, MOTIVO_CATALOGO);

    async function cargarVehiculoCompleto(page: Page) {
      await page.fill("input[name=patente]", "aa111aa");
      await elegirVersion(page, "2007", "palio 1.4");
      await page.fill("input[name=codigoPostal]", "1425");
      await page.fill("input[name=localidad]", "Tandil");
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
      // La patente vuelve en un campo editable, no como texto (CA-7).
      await expect(page.locator("input[name=patente]")).toHaveValue("AA111AA");
      await expect(page.getByRole("button", { name: "Cambiar patente" })).toHaveCount(0);
      await expect(page.locator("input[name=anio]")).toHaveValue("2007");
      await expect(page.getByRole("button", { name: "Cambiar vehículo" })).toBeVisible();
      await expect(page.locator("input[name=codigoPostal]")).toHaveValue("1425");
      await expect(page.locator("input[name=localidad]")).toHaveValue("Tandil");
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

test("ERP-342 · DNI independiente, doble envío y resultado parcial", async ({ page }) => {
  test.skip(process.env.E2E_HUB_SINTETICO !== "1", "Requiere el doble local del hub.");
  await iniciarSesion(page);
  await llegarConClienteElegido(page);
  const dni = page.locator("input[name=dniConductor]");
  await expect(dni).toHaveValue("");
  await page.fill("input[name=patente]", "aa000ts");
  await elegirVersion(page, "2007", "palio 1.4");
  await page.fill("input[name=codigoPostal]", "1425");
  await page.fill("input[name=localidad]", "Palermo");
  await dni.fill("123");
  await dni.press("Enter");
  await expect(page.getByText("El DNI debe tener 7 u 8 números.")).toBeVisible();
  await expect(dni).toBeFocused();
  await sinScrollHorizontal(page);
  await dni.fill("12.345.678");
  const calcular = page.getByRole("button", { name: "Calcular cotización" });
  const consultas = async () => (await page.request.get("http://127.0.0.1:3219/consultas")).json();
  const inicial = await consultas();
  await calcular.dblclick();
  await expect(page.getByText("Cargando", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Listo", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Sancor Seguros", { exact: true })).toBeVisible();
  await sinScrollHorizontal(page);
  const planes = page.getByRole("checkbox");
  await expect(planes).toHaveCount(2);
  expect(await consultas()).toBe(inicial + 1);
  await planes.first().check();
  await planes.last().check();
  const armar = page.getByRole("button", { name: "Armar propuesta" });
  await expect(armar).toBeEnabled();
  await page.getByRole("link", { name: /Volver/ }).click();
  await expect(dni).toHaveValue("12345678");
  await dni.clear();
  await calcular.click();
  await expect(page.getByText("Falta el DNI del conductor.")).toBeVisible();
  await expect(planes).toHaveCount(1);
  await expect(planes).not.toBeChecked();
  await expect(armar).toBeDisabled();
  await sinScrollHorizontal(page);
});
