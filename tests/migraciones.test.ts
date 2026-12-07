import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import type { PGlite } from '@electric-sql/pglite'
import { emptyDb, makeDb, runSqlDir, sqlFiles } from './pg-harness'

const leer = (f: string) => readFileSync(f, 'utf8')
const huella = async (db: PGlite) => (await db.query<{ huella: string }>(leer('tests/sql/huella_catalogo.sql'))).rows[0].huella

type Resultado = { pruebas: number; fallas: number; detalle: [string, boolean, unknown][] }
/** La prueba de punta a punta siempre termina con un error "RESULTADO {...}" que deshace todo lo que hizo. */
async function puntaAPunta(db: PGlite): Promise<Resultado> {
  try { await db.exec(leer('tests/sql/seguridad_punta_a_punta.sql')) } catch (e) {
    const m = /RESULTADO (\{.*\})/s.exec(String((e as Error).message))
    if (m) return JSON.parse(m[1])
    throw e
  }
  throw new Error('la prueba de punta a punta no terminó con RESULTADO')
}
const fallidas = (r: Resultado) => r.detalle.filter(([, ok]) => !ok).map(([t]) => t)

describe('migraciones de Supabase', () => {
  it('desde cero, las migraciones arman la base y pasan los 42 chequeos de punta a punta', async () => {
    const r = await puntaAPunta(await makeDb())
    expect(fallidas(r)).toEqual([])
    expect(r.pruebas).toBe(42)
  })

  it('sobre la historia real (legacy 0001–0004) el baseline no cambia nada y se llega al mismo esquema que desde cero', async () => {
    const db = await emptyDb()
    await runSqlDir(db, 'supabase/legacy')
    const [baseline, ...resto] = sqlFiles('supabase/migrations')
    expect(baseline).toMatch(/_baseline_esquema_existente\.sql$/)
    const antes = await huella(db)
    await db.exec(leer(baseline))
    expect(await huella(db)).toBe(antes)
    for (const f of resto) await db.exec(leer(f))
    expect(await huella(db)).toBe(await huella(await makeDb()))
    expect(fallidas(await puntaAPunta(db))).toEqual([])
  })

  it('volver a correr las migraciones no cambia nada (no reaparecen las funciones en public)', async () => {
    const db = await makeDb()
    const antes = await huella(db)
    await runSqlDir(db, 'supabase/migrations')
    expect(await huella(db)).toBe(antes)
    const visibles = await db.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace and proname in ('is_member', 'role_in', 'org_is_pro', 'user_has_pro')`)
    expect(visibles.rows).toEqual([])
  })
})
