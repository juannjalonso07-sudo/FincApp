import { describe, it, expect, beforeAll } from 'vitest'
import { makeDb, asUser } from './pg-harness'
import { PLANES_ABIERTOS, PLAN_INFO, canUse, fincasLeft } from '../src/plans/plans'

const U1 = '44444444-4444-4444-4444-444444444444'
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const H = (n: number) => `${String(1000 + n).padStart(13, '0')}-00000-nodoP`
let db: Awaited<ReturnType<typeof makeDb>>, org: string
const push = async (ops: any[]) => (await asUser(db, U1, `select sync_push($1::uuid, $2::jsonb) r`, [org, JSON.stringify(ops)])).rows[0].r

beforeAll(async () => {
  db = await makeDb()
  org = (await asUser(db, U1, `select create_org('Empresa abierta') id`)).rows[0].id
})

describe('planes abiertos por ahora (todo lo del Pro para todos, menos Piche)', () => {
  it('la app y la base tienen la llave prendida', async () => {
    expect(PLANES_ABIERTOS).toBe(true)
    expect(((await db.query(`select planes_abiertos from private.ajustes`)).rows[0] as any).planes_abiertos).toBe(true)
  })
  it('en la app: PDF, Excel, pizarra y fincas sin límite aunque la empresa sea Gratis', () => {
    expect(canUse('free', 'exportReports')).toBe(true)
    expect(canUse('free', 'regionalPrices')).toBe(true)
    expect(fincasLeft('free', 5)).toBe(Infinity)
  })
  it('una empresa Gratis puede cargar varias fincas y crear otra empresa', async () => {
    const r = await push([{ op: 'a1', entity: 'finca', id: id(1), hlc: H(1), set: { n: 'Uno' } }, { op: 'a2', entity: 'finca', id: id(2), hlc: H(2), set: { n: 'Dos' } }])
    expect(r.applied).toEqual(['a1', 'a2'])
    await expect(asUser(db, U1, `select create_org('Segunda empresa')`)).resolves.toBeTruthy()
  })
  it('ve la pizarra de precios regionales', async () => {
    await db.exec(`insert into regional_prices(region,esp,dest,price,week) values ('Mendoza','durazno','industria',410,'2026-11-16')`)
    expect((await asUser(db, U1, `select * from regional_prices`)).rows.length).toBe(1)
  })
  it('Piche NO se abre: sigue con el tope del plan pagado', async () => {
    expect(((await db.query(`select public.piche_limite($1::uuid) l`, [org])).rows[0] as any).l).toBe(PLAN_INFO.free.pichePorMes)
    await db.exec(`update organizations set plan='pro' where id='${org}'`)
    expect(((await db.query(`select public.piche_limite($1::uuid) l`, [org])).rows[0] as any).l).toBe(PLAN_INFO.pro.pichePorMes)
  })
  it('al cerrar los planes vuelven los límites', async () => {
    await db.exec(`update organizations set plan='free' where id='${org}'; update private.ajustes set planes_abiertos = false`)
    const r = await push([{ op: 'a3', entity: 'finca', id: id(3), hlc: H(3), set: { n: 'Tres' } }])
    expect(r.rejected[0].reason).toBe('plan_limit_fincas')
    expect((await asUser(db, U1, `select * from regional_prices`)).rows.length).toBe(0)
  })
})
