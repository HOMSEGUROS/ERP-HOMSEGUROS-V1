// Datos de prueba del E2E de «cotizar: elegir cliente» (ERP-89).
// Usa la service role key de la base LOCAL (front/.env.local). Es infraestructura
// de test: ningún código de la app importa este archivo. Todo lo que crea tiene el
// prefijo e2e.* y se borra al terminar. Nunca correr contra una base real.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
// @ts-expect-error ws no trae tipos en este repo y solo se usa como transporte de Realtime.
import ws from "ws";

export const PASSWORD = "E2e-Prueba-2026!";
export const PAS_A = "e2e.pas.a@test.local";
export const PAS_B = "e2e.pas.b@test.local";
export const DIRECTIVO = "e2e.directivo@test.local";
/** DNI que tienen los dos PAS, cada uno en un cliente distinto. */
export const DNI_COMPARTIDO = "41111222";
/** DNI que solo tiene el PAS B. */
export const DNI_SOLO_B = "41999000";

const CORREOS = [PAS_A, PAS_B, DIRECTIVO];

function admin(): SupabaseClient {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // Si no existe, se usan las variables del entorno.
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY (front/.env.local).");
  if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error(`El E2E solo corre contra la base local, no contra ${url}.`);
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    realtime: { transport: ws as never },
  });
}

async function check<T>(r: PromiseLike<{ data: T; error: { message: string } | null }>, que: string): Promise<NonNullable<T>> {
  const { data, error } = await r;
  if (error) throw new Error(`${que}: ${error.message}`);
  return data as NonNullable<T>;
}

async function crearUsuario(db: SupabaseClient, email: string, rol: "pas" | "directivo", nombre: string, dni: number) {
  const { data, error } = await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error) throw new Error(`createUser ${email}: ${error.message}`);
  const id = data.user.id;
  await check(
    db.from("usuario").insert({
      id, email, nombre, apellido: "E2E", dni, telefono: "11 0000-0000", rol,
      organizacion: "E2E", estado: "activo",
    }),
    `usuario ${email}`,
  );
  if (rol === "pas") {
    await check(db.from("productor").insert({ id, matricula_ssn: String(90000 + (dni % 1000)) }), `productor ${email}`);
  }
  return id;
}

async function crearCliente(
  db: SupabaseClient,
  idProductor: string,
  idAseguradora: number,
  c: { nombre: string; apellido: string; dni: string; localidad?: string; telefono?: string; polizas: ("AU" | "HO")[] },
) {
  const a = await check(
    db.from("asegurado").insert({
      id_productor: idProductor, nombre: c.nombre, apellido: c.apellido,
      email: `${c.nombre}.${c.apellido}@ejemplo.test`.toLowerCase(),
      tipo_documento_sigla: "DNI", numero_documento: c.dni,
      localidad: c.localidad ?? null, telefono: c.telefono ?? null,
    }).select("id").single(),
    `asegurado ${c.apellido}`,
  );
  let n = 0;
  for (const tipo of c.polizas) {
    n += 1;
    await check(
      db.from("poliza").insert({
        numero_poliza: `E2E-${c.dni}-${n}`, id_aseguradora: idAseguradora, id_asegurado: a.id, tipo,
        valor_poliza: 1000000, fecha_inicio: "2026-01-01", fecha_fin: "2027-01-01",
        fecha_prox_pago: "2027-01-01", cuotas: 12,
      }),
      `poliza ${c.apellido}`,
    );
  }
}

export async function limpiar() {
  const db = admin();
  const usuarios = await check(db.from("usuario").select("id").in("email", CORREOS), "buscar usuarios");
  const ids = usuarios.map((u) => u.id);
  if (ids.length) {
    // Primero las propuestas: sus filas impiden borrar al productor y al cliente (ERP-95).
    await check(db.from("propuesta").delete().in("id_productor", ids), "borrar propuestas");
    for (const id of ids) {
      const pdfs = await check(db.storage.from("propuestas").list(id), "listar PDF");
      if (pdfs.length) await check(db.storage.from("propuestas").remove(pdfs.map((p) => `${id}/${p.name}`)), "borrar PDF");
    }
    const aseg = await check(db.from("asegurado").select("id").in("id_productor", ids), "buscar asegurados");
    const idsAseg = aseg.map((a) => a.id);
    if (idsAseg.length) {
      await check(db.from("poliza").delete().in("id_asegurado", idsAseg), "borrar pólizas");
      await check(db.from("asegurado").delete().in("id", idsAseg), "borrar asegurados");
    }
    await check(db.from("productor").delete().in("id", ids), "borrar productores");
    await check(db.from("usuario").delete().in("id", ids), "borrar usuarios");
    for (const id of ids) await db.auth.admin.deleteUser(id);
  }
}

/** Lo que quedó guardado al generar propuestas con un PAS, de la más vieja a la más nueva (ERP-95). */
export async function propuestasDe(email: string) {
  const db = admin();
  const { id } = await check(db.from("usuario").select("id").eq("email", email).single(), "buscar PAS");
  const filas = await check(
    db
      .from("propuesta")
      .select("id, cotizacion_id, estado, cliente_nombre, comentario, pdf_path, propuesta_opcion(prima, rotulo, suma_estimada)")
      .eq("id_productor", id)
      .order("generada_en"),
    "leer propuestas",
  );
  const pdfs = await check(db.storage.from("propuestas").list(id), "listar PDF");
  const auditorias = await check(
    db.from("auditoria").select("referencia").eq("usuario_id", id).eq("accion", "propuesta-generada"),
    "leer auditoría",
  );
  return { filas, pdfs: pdfs.map((p) => `${id}/${p.name}`), auditadas: auditorias.map((a) => a.referencia as string) };
}

export async function sembrar() {
  await limpiar();
  const db = admin();
  const a = await crearUsuario(db, PAS_A, "pas", "Ana", 91000001);
  const b = await crearUsuario(db, PAS_B, "pas", "Beto", 91000002);
  await crearUsuario(db, DIRECTIVO, "directivo", "Dora", 91000003);
  const aseg = await check(
    db.from("aseguradora").upsert({ codigo: "DEMO", nombre: "Aseguradora de ejemplo" }, { onConflict: "codigo" }).select("id").single(),
    "aseguradora",
  );
  // PAS A: un cliente con una póliza y localidad, y uno con dos pólizas y sin teléfono.
  await crearCliente(db, a, aseg.id, { nombre: "Ana", apellido: "Unoa", dni: DNI_COMPARTIDO, localidad: "Rosario", telefono: "3415550001", polizas: ["AU"] });
  await crearCliente(db, a, aseg.id, { nombre: "Bruno", apellido: "Unob", dni: "41000002", polizas: ["AU", "HO"] });
  // PAS B: otro cliente con el MISMO documento, y uno que solo tiene B.
  await crearCliente(db, b, aseg.id, { nombre: "Carla", apellido: "Dosa", dni: DNI_COMPARTIDO, localidad: "Salta", polizas: ["HO"] });
  await crearCliente(db, b, aseg.id, { nombre: "Dario", apellido: "Dosb", dni: DNI_SOLO_B, polizas: ["AU"] });
}
