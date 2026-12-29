// Postgres en memoria con el esquema y los datos reales del proyecto.
// Sirve para desarrollar y probar sin conexión. No sustituye a Supabase:
// no hay cuentas, archivos ni tiempo real.
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const raiz = new URL("../supabase/", import.meta.url);

export async function crearBase() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated, service_role;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid, bucket_id text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select, insert, update, delete on storage.objects to authenticated;
    create publication supabase_realtime;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `);
  for (const archivo of (await readdir(new URL("migrations/", raiz))).sort()) {
    // En una sola transacción, igual que el editor SQL de Supabase.
    await db.exec(`begin;\n${await readFile(new URL(`migrations/${archivo}`, raiz), "utf8")}\n;commit;`);
  }
  for (const datos of ["seed.sql", "demo-menu-ampliado.sql", "demo-mesas.sql"]) await db.exec(await readFile(new URL(datos, raiz), "utf8"));
  return db;
}

/** Las ventas inventadas que se ven en el panel. Va después de dar de alta al personal, para usar sus nombres. */
export const cargarVentas = async (db) => db.exec(await readFile(new URL("demo-ventas.sql", raiz), "utf8"));
