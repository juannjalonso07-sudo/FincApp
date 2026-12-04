import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { makeDb } from './pg-harness'
it('0004 se puede correr dos veces y después de 0003', async () => {
  const db = await makeDb()
  const sql = readFileSync('supabase/migrations/0004_operacion_cobro_legal.sql', 'utf8')
  await db.exec(readFileSync('supabase/migrations/0003_hardening.sql', 'utf8'))
  await db.exec(sql); await db.exec(sql)
  const src = (await db.query(`select prosrc from pg_proc where proname='sync_push'`)).rows[0] as any
  expect(src.prosrc).toContain('manager_fields')
})
