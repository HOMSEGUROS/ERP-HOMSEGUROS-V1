// Supabase local con precios y catálogo de mentira, solo para el E2E. Reenvía todo a Supabase local salvo las Edge
// Functions `cotizar` y `vehiculos`, que consultan a Mercantil. Lo levanta `playwright.config.ts`. Ninguna prueba que
// pase por acá registra una cotización en una compañía.
//
// `PUT /falso` cambia lo que responde `cotizar` y pone la cuenta de consultas en cero. `GET /falso` devuelve la cuenta.
import http from "node:http";

const PUERTO = 54399;
const SUPABASE = { host: "127.0.0.1", port: 54321 };

const inicial = () => ({ status: 200, demoraMs: 0, planes: [], consultas: 0 });
let estado = inicial();

function responder(res, cuerpo, status = 200) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(cuerpo));
}

async function leerJson(req) {
  let texto = "";
  for await (const parte of req) texto += parte;
  return JSON.parse(texto);
}

function reenviar(req, res) {
  const pedido = http.request({ ...SUPABASE, path: req.url, method: req.method, headers: req.headers }, (respuesta) => {
    res.writeHead(respuesta.statusCode, respuesta.headers);
    respuesta.pipe(res);
  });
  pedido.on("error", () => responder(res, { error: "Supabase local no responde" }, 502));
  req.pipe(pedido);
}

http
  .createServer(async (req, res) => {
    const { pathname } = new URL(req.url, `http://${req.headers.host}`);
    if (pathname === "/falso") {
      if (req.method === "PUT") estado = { ...inicial(), ...(await leerJson(req)) };
      return responder(res, { consultas: estado.consultas });
    }
    if (!pathname.startsWith("/functions/")) return reenviar(req, res);


    if (pathname === "/functions/v1/cotizar") {
      estado.consultas += 1;
      const { status, planes, demoraMs, dniEsperado } = estado;
      if (dniEsperado !== undefined) {
        const { conductor } = await leerJson(req);
        const esperado = dniEsperado === null ? undefined : { dni: dniEsperado };
        if (JSON.stringify(conductor) !== JSON.stringify(esperado)) return responder(res, {}, 400);
      } else req.resume();
      return void setTimeout(() => responder(res, status === 200 ? planes : { error: "falla de prueba" }, status), demoraMs);
    }
    req.resume();
    if (pathname === "/functions/v1/vehiculos/buscar") {
      return responder(res, { resultados: [{ infoauto: 170365, nombre: "FIAT PALIO 1.4 FIRE 5P" }], total: 1 });
    }
    if (pathname.startsWith("/functions/v1/vehiculos")) return responder(res, { valor: 7524000 });
    return responder(res, { error: "función sin doble" }, 503);
  })
  .listen(PUERTO, "127.0.0.1");
