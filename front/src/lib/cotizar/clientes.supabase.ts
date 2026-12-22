import "server-only";

import { createClient } from "../supabase/server";
import type { ClienteDetalle, ClienteResumen, ClientesRepo } from "./clientes";
import {
  aDetalle,
  aResumen,
  buscarDocumento,
  type FilaClienteDetalle,
  type FilaClienteResumen,
} from "./clientes.mapeo";

// Implementación de ClientesRepo con Supabase. Corre con el cliente de la sesión del PAS: la RLS de
// `asegurado` (asegurado_select_propio) y el filtro por auth.uid() dentro de
// clientes_del_productor() limitan todo a su productor. El productor nunca
// llega como parámetro. Solo lecturas (CA-20).
export class ClientesRepoSupabase implements ClientesRepo {
  // Función SECURITY DEFINER: resuelve ramo y cantidad de pólizas, que la RLS
  // de `poliza` no deja leer con una sesión de Supabase Auth (spec 4.3.e).
  private async filasDelProductor(): Promise<FilaClienteResumen[]> {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("clientes_del_productor");
    if (error) throw new Error(`No se pudieron leer los clientes: ${error.message}`);
    return (data ?? []) as FilaClienteResumen[];
  }

  async listarClientesDelProductor(): Promise<ClienteResumen[]> {
    return (await this.filasDelProductor()).map(aResumen);
  }

  async obtenerCliente(id: string): Promise<ClienteDetalle | null> {
    if (!/^\d+$/.test(id)) return null;
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("asegurado")
      .select("id, nombre, apellido, email, telefono, tipo_documento_sigla, numero_documento")
      .eq("id", Number(id))
      .maybeSingle<FilaClienteDetalle>();
    if (error) throw new Error(`No se pudo leer el cliente: ${error.message}`);
    return data ? aDetalle(data) : null;
  }

  async buscarPorDocumentoEnMiCartera(tipoDocumento: string, numeroDocumento: string): Promise<ClienteResumen | null> {
    return buscarDocumento(await this.filasDelProductor(), tipoDocumento, numeroDocumento);
  }
}
