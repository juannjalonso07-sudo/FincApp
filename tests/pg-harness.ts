import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))

/** Base vacía con los roles de Supabase simulados, sin migraciones. Como en Supabase, service_role saltea RLS. */
export async function emptyDb() {
  const db = new PGlite()
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;`)
  // auth.users como en Supabase (solo las columnas que usa FincApp); la app no tiene permisos sobre ella.
  await db.exec(`create schema auth; create table auth.users (id uuid primary key, email varchar(255), raw_user_meta_data jsonb); revoke all on schema auth from public;`)
  return db
}

/** Archivos .sql de una carpeta del repo, en orden (las migraciones empiezan con su versión). */
export const sqlFiles = (dir: string) => readdirSync(join(here, '..', dir)).filter((x) => x.endsWith('.sql')).sort().map((f) => join(here, '..', dir, f))

/** Corre en orden los .sql de una carpeta del repo. */
export async function runSqlDir(db: PGlite, dir: string) {
  for (const f of sqlFiles(dir)) await db.exec(readFileSync(f, 'utf8'))
}

/** Base de datos PostgreSQL real (WASM) con las migraciones de FincApp y roles de Supabase simulados. */
export async function makeDb() {
  const db = await emptyDb()
  await runSqlDir(db, 'supabase/migrations')
  return db
}

const emails = new Map<string, string>()
export const setEmail = (uid: string, email: string) => emails.set(uid, email)

/** Ejecuta una consulta "como" un usuario autenticado (igual que PostgREST: rol + claim sub). */
export async function asUser<T = any>(db: PGlite, uid: string | null, sql: string, params: any[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`)
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)`, [uid ?? '', JSON.stringify({ sub: uid, email: uid ? emails.get(uid) ?? `${uid}@test.local` : null })])
    return tx.query<T>(sql, params)
  })
}
