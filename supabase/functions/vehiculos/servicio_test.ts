import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ServicioVehiculos } from "./servicio.ts";
import { AppError } from "../_shared/types.ts";
import type { HttpClient } from "../_shared/httpClient.ts";
import {
  resetMercantilTokenCacheForTests,
  setMercantilNowForTests,
} from "../_shared/mercantil.ts";

const ENV: Record<string, string> = {
  MERCANTIL_API_BASE: "https://api.test",
  MERCANTIL_SUBSCRIPTION_KEY: "sub-test",
  MERCANTIL_CLIENT_ID: "cid",
  MERCANTIL_USERNAME: "u",
  MERCANTIL_PASSWORD: "p",
  MERCANTIL_PRODUCTOR_ID: "1",
};

const signal = new AbortController().signal;

// Forma real de GET /vehiculos/v1/?q=palio 1.4&anio=2007 (apidev): codigo, nombre, propulsion, infoauto.
const wire = {
  datos: [
    { codigo: 20512, nombre: "FIAT PALIO 1.4 FIRE ELX", propulsion: "NAFTA", infoauto: 20512 },
    { codigo: 20513, nombre: "FIAT PALIO 1.4 FIRE", propulsion: "NAFTA", infoauto: 20513 },
  ],
  cantidad: 2,
  total: 2,
};

interface Llamada {
  metodo: "GET" | "POST";
  path: string;
  headers?: Record<string, string>;
}

function clienteFalso(getRespuestas: Array<unknown | AppError>) {
  const llamadas: Llamada[] = [];
  let g = 0;
  const cliente = {
    post: (path: string, _b: unknown, _s: AbortSignal, headers?: Record<string, string>) => {
      llamadas.push({ metodo: "POST", path, headers });
      return Promise.resolve({ access_token: `jwt-${llamadas.filter((l) => l.metodo === "POST").length}`, expires_in: 3600 });
    },
    get: (path: string, _s: AbortSignal, headers?: Record<string, string>) => {
      llamadas.push({ metodo: "GET", path, headers });
      const r = getRespuestas[Math.min(g++, getRespuestas.length - 1)];
      return r instanceof AppError ? Promise.reject(r) : Promise.resolve(r);
    },
  } as unknown as HttpClient;
  return { cliente, llamadas };
}

function conEntorno(fn: () => Promise<void>, env = ENV) {
  return async () => {
    const guardado = Object.keys(ENV).map((k) => [k, Deno.env.get(k)] as const);
    for (const k of Object.keys(ENV)) Deno.env.delete(k);
    for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
    resetMercantilTokenCacheForTests();
    setMercantilNowForTests(() => 1_000_000);
    try {
      await fn();
    } finally {
      resetMercantilTokenCacheForTests();
      setMercantilNowForTests(() => Date.now());
      for (const [k, v] of guardado) {
        if (v === undefined) Deno.env.delete(k);
        else Deno.env.set(k, v);
      }
    }
  };
}

Deno.test(
  "buscar pide a Mercantil con q codificado, anio, limit 20 y tipo AUTO, y mapea la lista",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([wire]);
    const r = await new ServicioVehiculos(cliente).buscar("Citroen C3", 2007, signal);
    assertEquals(r, {
      resultados: [
        { infoauto: 20512, nombre: "FIAT PALIO 1.4 FIRE ELX" },
        { infoauto: 20513, nombre: "FIAT PALIO 1.4 FIRE" },
      ],
      total: 2,
    });
    const get = llamadas.find((l) => l.metodo === "GET")!;
    assertEquals(get.path, "/vehiculos/v1/?q=Citroen%20C3&anio=2007&limit=20&tipo=AUTO");
    assertEquals(get.headers?.Authorization, "Bearer jwt-1");
    assertEquals(get.headers?.["Ocp-Apim-Subscription-Key"], "sub-test");
  }),
);

Deno.test(
  "buscar descarta entradas sin infoauto entero o sin nombre y usa el total de Mercantil",
  conEntorno(async () => {
    const { cliente } = clienteFalso([{
      datos: [
        { nombre: "SIN CODIGO" },
        { nombre: "", infoauto: 5 },
        { nombre: "CODIGO TEXTO", infoauto: "7" },
        { nombre: "BUENO", infoauto: 9 },
      ],
      total: 57,
    }]);
    const r = await new ServicioVehiculos(cliente).buscar("bueno", 2020, signal);
    assertEquals(r, { resultados: [{ infoauto: 9, nombre: "BUENO" }], total: 57 });
  }),
);

Deno.test(
  "buscar descarta entradas con infoauto 0 o negativo (ej. RENAULT CLIO IV 1.2 en apidev)",
  conEntorno(async () => {
    const { cliente } = clienteFalso([{
      datos: [
        { codigo: 24441921, nombre: "RENAULT CLIO IV 1.2", propulsion: 1, infoauto: 0 },
        { codigo: 1, nombre: "NEGATIVO", propulsion: 1, infoauto: -5 },
        { codigo: 2, nombre: "FIAT PALIO 1.4 FIRE ELX", propulsion: 1, infoauto: 20512 },
      ],
      cantidad: 3,
      total: 3,
    }]);
    const r = await new ServicioVehiculos(cliente).buscar("Renault clio", 2021, signal);
    assertEquals(r.resultados, [{ infoauto: 20512, nombre: "FIAT PALIO 1.4 FIRE ELX" }]);
  }),
);

Deno.test(
  "versiones descarta entradas con codigo 0 o negativo",
  conEntorno(async () => {
    const { cliente } = clienteFalso([[
      { codigo: 0, desc: "SIN INFOAUTO" },
      { codigo: -1, desc: "NEGATIVO" },
      { codigo: 120606, desc: "ONIX 1.0T LTZ L/21" },
    ]]);
    const r = await new ServicioVehiculos(cliente).versiones(12, 2024, "ONIX", signal);
    assertEquals(r, [{ infoauto: 120606, nombre: "ONIX 1.0T LTZ L/21" }]);
  }),
);

Deno.test(
  "buscar con respuesta vacía o sin datos devuelve lista vacía",
  conEntorno(async () => {
    const { cliente } = clienteFalso([{ datos: [], cantidad: 0, total: 0 }, {}]);
    const s = new ServicioVehiculos(cliente);
    assertEquals(await s.buscar("zzz", 2007, signal), { resultados: [], total: 0 });
    assertEquals(await s.buscar("zzz", 2007, signal), { resultados: [], total: 0 });
  }),
);

Deno.test(
  "ante 401 invalida el token, pide otro y reintenta una sola vez",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([new AppError("HTTP 401", "HTTP_PROVEEDOR", 401), wire]);
    const r = await new ServicioVehiculos(cliente).buscar("palio", 2007, signal);
    assertEquals(r.resultados.length, 2);
    assertEquals(llamadas.filter((l) => l.metodo === "POST").length, 2);
    const gets = llamadas.filter((l) => l.metodo === "GET");
    assertEquals(gets.map((g) => g.headers?.Authorization), ["Bearer jwt-1", "Bearer jwt-2"]);
  }),
);

Deno.test(
  "un segundo 401 no se reintenta y falla",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([new AppError("HTTP 401", "HTTP_PROVEEDOR", 401)]);
    await assertRejects(() => new ServicioVehiculos(cliente).buscar("palio", 2007, signal), AppError);
    assertEquals(llamadas.filter((l) => l.metodo === "GET").length, 2);
  }),
);

Deno.test(
  "un 500 de Mercantil no se reintenta",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([new AppError("HTTP 500", "HTTP_PROVEEDOR", 500)]);
    await assertRejects(() => new ServicioVehiculos(cliente).buscar("palio", 2007, signal), AppError);
    assertEquals(llamadas.filter((l) => l.metodo === "GET").length, 1);
  }),
);

Deno.test(
  "sin la configuración de Mercantil falla con CONFIG_PROVEEDOR y no llama a nadie",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([wire]);
    const err = await assertRejects(
      () => new ServicioVehiculos(cliente).buscar("palio", 2007, signal),
      AppError,
    );
    assertEquals((err as AppError).code, "CONFIG_PROVEEDOR");
    assertEquals(llamadas.length, 0);
  }, {}),
);

// ---- Catálogo y valor (T-5 y T-6). Formas de la colección de Postman de Mercantil. ----

const gets = (llamadas: Llamada[]) => llamadas.filter((l) => l.metodo === "GET");

const wireMarcas = [
  { desc: "CHEVROLET", codigo: 12 },
  { desc: "FIAT", codigo: 17 },
  { desc: "---------------", codigo: 0 }, // separador entre las más usadas y el resto
  { desc: "  ALFA  ROMEO ", codigo: 3 },
  { desc: "SIN CODIGO" },
  { desc: "CODIGO TEXTO", codigo: "7" },
  { codigo: 9 },
];

Deno.test(
  "marcas filtra el separador y lo inválido, limpia espacios y conserva el orden",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([wireMarcas]);
    const marcas = await new ServicioVehiculos(cliente).marcas(signal);
    assertEquals(marcas, [
      { codigo: 12, nombre: "CHEVROLET" },
      { codigo: 17, nombre: "FIAT" },
      { codigo: 3, nombre: "ALFA ROMEO" },
    ]);
    assertEquals(gets(llamadas)[0].path, "/vehiculos/v1/marcas");
  }),
);

Deno.test(
  "marcas se guarda 1 hora: la segunda llamada no vuelve a Mercantil y a la hora sí",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([wireMarcas]);
    let ahora = 5_000_000;
    const servicio = new ServicioVehiculos(cliente, () => ahora);
    await servicio.marcas(signal);
    ahora += 3_600_000 - 1;
    await servicio.marcas(signal);
    assertEquals(gets(llamadas).length, 1);
    ahora += 1;
    await servicio.marcas(signal);
    assertEquals(gets(llamadas).length, 2);
  }),
);

Deno.test(
  "marcas no guarda un fallo: la llamada siguiente vuelve a pedir",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([new AppError("HTTP 500", "HTTP_PROVEEDOR", 500), wireMarcas]);
    const servicio = new ServicioVehiculos(cliente);
    await assertRejects(() => servicio.marcas(signal), AppError);
    assertEquals((await servicio.marcas(signal)).length, 3);
    assertEquals(gets(llamadas).length, 2);
  }),
);

Deno.test(
  "marcas con respuesta que no es una lista da lista vacía",
  conEntorno(async () => {
    const { cliente } = clienteFalso([{ datos: [] }]);
    assertEquals(await new ServicioVehiculos(cliente).marcas(signal), []);
  }),
);

Deno.test(
  "modelos pide marca y año, devuelve los textos tal cual y descarta lo que no es texto",
  conEntorno(async () => {
    const wireModelos = ["CAMARO SS                     L|17", "ONIX", "", 5, null, "SPIN"];
    const { cliente, llamadas } = clienteFalso([wireModelos]);
    const r = await new ServicioVehiculos(cliente).modelos(12, 2024, signal);
    assertEquals(r, ["CAMARO SS                     L|17", "ONIX", "SPIN"]);
    assertEquals(gets(llamadas)[0].path, "/vehiculos/v1/marcas/12/2024");
  }),
);

Deno.test(
  "modelos de una marca que Mercantil rechaza con 400 (ERR0066) es SOLICITUD_INVALIDA",
  conEntorno(async () => {
    const { cliente } = clienteFalso([new AppError("HTTP 400", "HTTP_PROVEEDOR", 400)]);
    const err = await assertRejects(() => new ServicioVehiculos(cliente).modelos(9999, 2024, signal), AppError);
    assertEquals([(err as AppError).code, (err as AppError).httpStatus], ["SOLICITUD_INVALIDA", 400]);
  }),
);

Deno.test(
  "modelos con un 500 sigue siendo un fallo del proveedor",
  conEntorno(async () => {
    const { cliente } = clienteFalso([new AppError("HTTP 500", "HTTP_PROVEEDOR", 500)]);
    const err = await assertRejects(() => new ServicioVehiculos(cliente).modelos(12, 2024, signal), AppError);
    assertEquals((err as AppError).code, "HTTP_PROVEEDOR");
  }),
);

Deno.test(
  "versiones codifica el modelo en la ruta y devuelve infoauto y nombre sin espacios de relleno",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([[
      { codigo: 120606, desc: "ONIX 1.0T LTZ L/21" },
      { codigo: 120578, desc: "ONIX 1.0T PLUS PREMIER I       L/19" },
      { codigo: "x", desc: "CODIGO TEXTO" },
      { codigo: 5, desc: "   " },
      { codigo: 6 },
    ]]);
    const r = await new ServicioVehiculos(cliente).versiones(12, 2024, "CAMARO SS   L|17", signal);
    assertEquals(r, [
      { infoauto: 120606, nombre: "ONIX 1.0T LTZ L/21" },
      { infoauto: 120578, nombre: "ONIX 1.0T PLUS PREMIER I L/19" },
    ]);
    assertEquals(gets(llamadas)[0].path, "/vehiculos/v1/marcas/12/2024/CAMARO%20SS%20%20%20L%7C17");
  }),
);

Deno.test(
  "versiones con un modelo que intenta cambiar la ruta lo deja codificado",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([[]]);
    await new ServicioVehiculos(cliente).versiones(12, 2024, "A/../B?x=1", signal);
    assertEquals(gets(llamadas)[0].path, "/vehiculos/v1/marcas/12/2024/A%2F..%2FB%3Fx%3D1");
  }),
);

Deno.test(
  "versiones de un modelo que Mercantil rechaza con 400 es SOLICITUD_INVALIDA",
  conEntorno(async () => {
    const { cliente } = clienteFalso([new AppError("HTTP 400", "HTTP_PROVEEDOR", 400)]);
    const err = await assertRejects(() => new ServicioVehiculos(cliente).versiones(12, 2024, "X", signal), AppError);
    assertEquals((err as AppError).code, "SOLICITUD_INVALIDA");
  }),
);

const registros = (...ids: Array<unknown>) => ids.map((id) => ({ nombre: "X", infoauto: 170502, estado: "A", id }));
const valores = (...datos: Array<{ anio: number; valor: unknown }>) => ({ descripcion: "X", desde: 2006, hasta: 2007, datos });

Deno.test(
  "valor pasa de infoauto a id y devuelve el valor del año pedido (CA-9)",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([
      registros(984911),
      valores({ anio: 2007, valor: 7_524_000 }, { anio: 2006, valor: 7_467_000 }),
    ]);
    assertEquals(await new ServicioVehiculos(cliente).valor(170502, 2006, signal), 7_467_000);
    assertEquals(gets(llamadas).map((g) => g.path), [
      "/vehiculos/v1/infoauto/170502",
      "/vehiculos/v1/984911/valores",
    ]);
  }),
);

Deno.test(
  "valor con varios registros del mismo infoauto usa el primero",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([
      registros(984911, 937211, 555),
      valores({ anio: 2007, valor: 100 }),
    ]);
    await new ServicioVehiculos(cliente).valor(120503, 2007, signal);
    assertEquals(gets(llamadas)[1].path, "/vehiculos/v1/984911/valores");
  }),
);

Deno.test(
  "valor salta un primer registro sin id entero",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([registros(undefined, "7", 937211), valores({ anio: 2007, valor: 100 })]);
    assertEquals(await new ServicioVehiculos(cliente).valor(1, 2007, signal), 100);
    assertEquals(gets(llamadas)[1].path, "/vehiculos/v1/937211/valores");
  }),
);

Deno.test(
  "valor da null si el año no está, si el valor no es un número o si no hay datos",
  conEntorno(async () => {
    for (const wireValores of [valores({ anio: 2006, valor: 1 }), valores({ anio: 2007, valor: "100" }), valores(), {}]) {
      const { cliente } = clienteFalso([registros(1), wireValores]);
      assertEquals(await new ServicioVehiculos(cliente).valor(170502, 2007, signal), null);
    }
  }),
);

Deno.test(
  "valor da null y no pide /valores si el infoauto no tiene registros",
  conEntorno(async () => {
    const { cliente, llamadas } = clienteFalso([[]]);
    assertEquals(await new ServicioVehiculos(cliente).valor(1, 2007, signal), null);
    assertEquals(gets(llamadas).length, 1);
  }),
);

Deno.test(
  "valor da null si Mercantil responde 400 (EMI2923, el vehículo no existe), en cualquiera de los dos pasos",
  conEntorno(async () => {
    const el400 = new AppError("HTTP 400", "HTTP_PROVEEDOR", 400);
    const enInfoauto = clienteFalso([el400]);
    assertEquals(await new ServicioVehiculos(enInfoauto.cliente).valor(1, 2007, signal), null);
    const enValores = clienteFalso([registros(1), el400]);
    assertEquals(await new ServicioVehiculos(enValores.cliente).valor(1, 2007, signal), null);
  }),
);

Deno.test(
  "valor con un 500 o un tiempo agotado falla: el front muestra «No disponible»",
  conEntorno(async () => {
    const { cliente } = clienteFalso([registros(1), new AppError("HTTP 500", "HTTP_PROVEEDOR", 500)]);
    await assertRejects(() => new ServicioVehiculos(cliente).valor(1, 2007, signal), AppError);
    const abortado = clienteFalso([new AppError("abortada", "ABORTED")]);
    const err = await assertRejects(() => new ServicioVehiculos(abortado.cliente).valor(1, 2007, signal), AppError);
    assertEquals((err as AppError).code, "ABORTED");
  }),
);
