// Doble local para las Server Actions. Solo Auth y PostgREST llegan a Supabase local.
import { createServer, request } from "node:http";

let consultas = 0;
createServer(async (req, res) => {
  const ruta = req.url.split("?")[0];
  if (/^\/(auth|rest)\/v1\//.test(ruta)) {
    const destino = request({ host: "127.0.0.1", port: 54321, method: req.method, path: req.url, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    destino.on("error", () => res.writeHead(502).end());
    req.pipe(destino);
    return;
  }
  const json = (datos) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(datos));
  if (ruta === "/consultas") return json(consultas);
  if (ruta === "/health") return json({});
  if (ruta === "/functions/v1/vehiculos/buscar")
    return json({ resultados: [{ infoauto: 170502, nombre: "FIAT PALIO 1.4 FIRE ELX" }], total: 1 });
  if (ruta === "/functions/v1/vehiculos/valor") return json({ valor: 7524000 });
  if (ruta !== "/functions/v1/cotizar" || req.method !== "POST") return res.writeHead(404).end();
  consultas++;
  let cuerpo = "";
  for await (const parte of req) cuerpo += parte;
  const { conductor } = JSON.parse(cuerpo);
  if (conductor !== undefined && (!conductor || Object.keys(conductor).length !== 1 || !["12345678", "1234567"].includes(conductor.dni))) return res.writeHead(400).end();
  const plan = { moneda: "ARS", cobertura: "Terceros completo", vigenciaDesde: "2026-12-10", vigenciaHasta: "2027-01-10", estimado: false };
  await new Promise((resolve) => setTimeout(resolve, 500));
  if (conductor?.dni === "1234567") return res.writeHead(503).end();
  json([
    { ...plan, proveedorId: "prov_mercantil_andina", prima: 48900 },
    { ...plan, proveedorId: "prov_sancor_seguros", prima: conductor ? 45300 : 0,
      ...(!conductor && { estimado: true, error: "falta el documento del conductor" }) },
  ]);
}).listen(3219, "127.0.0.1");
