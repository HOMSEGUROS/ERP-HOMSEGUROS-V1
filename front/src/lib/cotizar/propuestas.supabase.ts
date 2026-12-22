import "server-only";

import { motivoSeguro } from "../errores";
import { createClient } from "../supabase/server";
import { nombreDelArchivo, textoVehiculo, type PropuestaGenerada } from "./propuesta";
import type { DatosPropuesta, PropuestasRepo } from "./propuestas";

const BUCKET = "propuestas";
// Alcanza para abrir el PDF y limita la exposición si se reenvía el enlace (ERP-95, SUP-2).
const SEGUNDOS_URL = 60;

type ClienteSupabase = Awaited<ReturnType<typeof createClient>>;

// Borra un PDF que no llegó a tener propuesta. La base no deja borrar uno que sí la tiene. Si queda en Storage,
// se registra para limpiarlo a mano, sin datos del cliente (ERP-95, SUP-11).
async function borrarPdf(supabase: ClienteSupabase, id: string, path: string, subido: boolean): Promise<void> {
  let motivo: string;
  try {
    const { data, error } = await supabase.storage.from(BUCKET).remove([path]);
    // Si la subida había fallado, lo normal es que no haya nada que borrar.
    if (!error && (data.length > 0 || !subido)) return;
    // Sin error y sin filas: la política no dejó borrarlo.
    motivo = error ? motivoSeguro(error) : "no se borró ningún archivo";
  } catch (error) {
    motivo = motivoSeguro(error);
  }
  console.error("[propuesta]", JSON.stringify({ evento: "propuesta.pdf_huerfano", id, motivo }));
}

async function quedoRegistrada(supabase: ClienteSupabase, id: string): Promise<boolean> {
  try {
    const { data } = await supabase.from("propuesta").select("id").eq("id", id).maybeSingle();
    return data !== null;
  } catch {
    return false;
  }
}

// PropuestasRepo con Supabase. Corre con la sesión del PAS: las políticas de Storage y de `propuesta` limitan todo a
// lo suyo, y la única escritura en las tablas es `registrar_propuesta`, que vuelve a validar y audita (spec ERP-95, 4.3).
export class PropuestasRepoSupabase implements PropuestasRepo {
  async guardar({ id, cotizacionId, productorId, resumen, generadaEn }: DatosPropuesta, pdf: Uint8Array): Promise<PropuestaGenerada> {
    const supabase = await createClient();
    const { cliente, vehiculo, opciones, comentario, cotizadaEn } = resumen;
    const path = `${productorId}/${id}.pdf`;

    // Primero el archivo: ninguna fila puede apuntar a un PDF que no existe.
    const subida = await supabase.storage.from(BUCKET).upload(path, pdf, { contentType: "application/pdf", upsert: false });
    if (subida.error) {
      // El archivo pudo quedar guardado aunque se haya perdido la respuesta.
      await borrarPdf(supabase, id, path, false);
      throw new Error(`No se pudo subir el PDF: ${subida.error.message}`);
    }

    const { id: idAsegurado, ...datosCliente } = cliente;
    const registro = await supabase.rpc("registrar_propuesta", {
      p_id: id,
      p_cotizacion_id: cotizacionId,
      p_id_asegurado: idAsegurado === undefined ? null : Number(idAsegurado),
      p_cliente: datosCliente,
      p_riesgo: vehiculo,
      p_opciones: opciones,
      p_comentario: comentario,
      p_cotizada_en: new Date(cotizadaEn).toISOString(),
    });
    // Se puede perder la respuesta con la propuesta ya guardada. En ese caso no falló nada.
    if (registro.error && !(await quedoRegistrada(supabase, id))) {
      await borrarPdf(supabase, id, path, true);
      throw new Error(`No se pudo registrar la propuesta: ${registro.error.message}`);
    }

    return {
      id,
      cotizacionId,
      generadaEn: generadaEn.toISOString(),
      nombreArchivo: nombreDelArchivo(cliente.nombre),
      cliente: cliente.nombre,
      vehiculo: textoVehiculo(vehiculo),
      cantidadOpciones: opciones.length,
      companiaDestacada: opciones[0].compania,
    };
  }

  async urlDelPdf(id: string): Promise<string | null> {
    const supabase = await createClient();
    const { data, error } = await supabase.from("propuesta").select("pdf_path").eq("id", id).maybeSingle<{ pdf_path: string }>();
    if (error) throw new Error(`No se pudo leer la propuesta: ${error.message}`);
    if (!data) return null;
    const firmada = await supabase.storage.from(BUCKET).createSignedUrl(data.pdf_path, SEGUNDOS_URL);
    if (firmada.error) throw new Error(`No se pudo abrir el PDF: ${firmada.error.message}`);
    return firmada.data.signedUrl;
  }
}
