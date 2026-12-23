import { afterEach, expect, it, vi } from "vitest";

import nextConfig from "../../../next.config";
import type { EstadoCotizacion } from "./estado";
import { generarPropuesta } from "./generacion";
import { esUuid } from "./uuid";

afterEach(() => vi.unstubAllGlobals());

it("`next dev` no escribe los argumentos de las Server Actions, entre ellos el DNI del conductor (CA-7)", () => {
  expect(nextConfig.logging).toMatchObject({ serverFunctions: false });
});

it("sin `crypto.randomUUID`, dos generaciones de la misma cotización llevan el mismo id aunque cambie el conductor", async () => {
  vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
  const estado: EstadoCotizacion = {
    ramo: "automotor",
    cliente: { nombre: "María", tipoDocumento: "DNI", numeroDocumento: "30123456" },
    vehiculo: { patente: "AB123CD", nombre: "Gol", anio: 2019, codigoPostal: "1414", localidad: "CABA", uso: "particular", gnc: false, ceroKm: false },
  };
  const accion = vi.fn().mockResolvedValue({ tipo: "error" });
  await generarPropuesta({ ...estado, dniConductor: "30111222" }, accion);
  await generarPropuesta({ ...estado, dniConductor: "28999111" }, accion);
  const [primero, segundo] = accion.mock.calls.map(([entrada]) => entrada.cotizacionId);
  expect(esUuid(primero)).toBe(true);
  expect(segundo).toBe(primero);
});
