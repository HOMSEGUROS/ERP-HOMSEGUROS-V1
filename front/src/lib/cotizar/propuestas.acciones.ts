"use server";

import { randomUUID } from "node:crypto";

import { verifySession } from "../auth/dal";
import { UsuarioRepoSupabase } from "../auth/provider.supabase";
import { motivoSeguro } from "../errores";
import { ClientesRepoSupabase } from "./clientes.supabase";
import { cotizarVehiculoAccion } from "./cotizador.acciones";
import type { ClienteCotizacion } from "./estado";
import { compararPrecios, leerEntradaPropuesta, opcionesDePlanes, type RespuestaGenerar, type ResumenPropuesta } from "./propuesta";
import { pdfDePropuesta } from "./propuesta-pdf";
import { PropuestasRepoSupabase } from "./propuestas.supabase";
import { esUuid } from "./uuid";
import { vehiculoDesdeEntrada } from "./vehiculo-entrada";

// Un cliente de la cartera se relee de la base: así un PAS no arma una propuesta con datos de un cliente ajeno
// ni pone un nombre distinto (ERP-95, 4.4). Uno nuevo todavía no existe en la base (RN-12).
async function clienteDeLaPropuesta(cliente: ClienteCotizacion): Promise<ClienteCotizacion | null> {
  return cliente.id === undefined ? cliente : new ClientesRepoSupabase().obtenerCliente(cliente.id);
}

async function generar(usuarioId: string, entrada: unknown): Promise<RespuestaGenerar> {
  const leida = leerEntradaPropuesta(entrada);
  const vehiculo = leida && vehiculoDesdeEntrada(leida.vehiculo, new Date().getFullYear());
  if (!leida || !vehiculo) return { tipo: "error" };
  const { cotizacionId = randomUUID(), planes: elegidos, comentario, dniConductor } = leida;
  if (!esUuid(cotizacionId)) return { tipo: "error" };

  const [cliente, pas] = await Promise.all([clienteDeLaPropuesta(leida.cliente), new UsuarioRepoSupabase().porId(usuarioId)]);
  if (!cliente || !pas) return { tipo: "error" };

  // Los precios que vio el PAS pueden ser viejos: se consulta de nuevo y se compara (RN-7).
  // El DNI queda en memoria del flujo: la recotización lo reenvía y no entra al resumen ni al PDF.
  const respuesta = dniConductor
    ? await cotizarVehiculoAccion(vehiculo, dniConductor)
    : await cotizarVehiculoAccion(vehiculo);
  if (respuesta.tipo !== "ok") return { tipo: "error" };
  const cotizadaEn = Date.now();
  const { planes, cambios } = compararPrecios(elegidos, respuesta.planes);
  if (cambios.length > 0) return { tipo: "cambiaron", planes: respuesta.planes, cambios };

  const resumen: ResumenPropuesta = {
    ramo: "automotor",
    cliente,
    vehiculo,
    opciones: opcionesDePlanes(planes, vehiculo.sumaAsegurada ?? null),
    cotizadaEn,
    comentario,
  };
  const generadaEn = new Date();
  const pdf = await pdfDePropuesta(resumen, pas.nombre, generadaEn);
  const propuesta = await new PropuestasRepoSupabase().guardar(
    { id: randomUUID(), cotizacionId, productorId: usuarioId, resumen, generadaEn },
    pdf,
  );
  return { tipo: "ok", propuesta };
}

// Server Action de «Generar PDF» (spec ERP-95, 4.1 y 4.4). El argumento viene del navegador y no es confiable.
// Consulta a la compañía y guarda un PDF en cada llamada: quien la use no debe dispararla dos veces.
export async function generarPropuestaAccion(entrada: unknown): Promise<RespuestaGenerar> {
  const sesion = await verifySession();
  if (sesion.rol !== "pas") throw new Error("Sin permiso");
  try {
    return await generar(sesion.usuarioId, entrada);
  } catch (error) {
    // Sin datos del cliente: solo el motivo, acotado y sin URLs.
    console.error("[propuesta]", JSON.stringify({ evento: "propuesta.fallo", motivo: motivoSeguro(error) }));
    return { tipo: "error" };
  }
}
