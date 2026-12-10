import { describe, it, expect, beforeAll } from 'vitest'
import { makeDb, asUser, setEmail } from './pg-harness'
import { CAMPOS_PLATA, can } from '../src/plans/plans'
import { cuaderno } from '../src/domain/reportes'

// El Encargado carga gastos y entregas pero no ve la plata, ni en pantalla ni en lo que baja del servidor.
const DUENO = 'a1111111-1111-1111-1111-111111111111'
const ENC = 'a3333333-3333-3333-3333-333333333333'
const OTRO = 'a2222222-2222-2222-2222-222222222222'
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const H = (n: number) => `${String(1000 + n).padStart(13, '0')}-00000-nodoP`

let db: Awaited<ReturnType<typeof makeDb>>, org: string
const push = async (uid: string, ops: any[]) => (await asUser(db, uid, `select sync_push($1::uuid, $2::jsonb) r`, [org, JSON.stringify(ops)])).rows[0] as any
const pull = async (uid: string) => ((await asUser(db, uid, `select sync_pull($1::uuid, 0, 1000) r`, [org])).rows[0] as any).r
const rec = (p: any, i: number) => p.records.find((x: any) => x.id === id(i))

beforeAll(async () => {
  setEmail(ENC, 'enc-plata@x.com')
  db = await makeDb()
  org = (await asUser(db, DUENO, `select create_org('Finca Plata') id`)).rows[0].id
  await asUser(db, OTRO, `select create_org('Otra') id`)
  const tok = (await asUser(db, DUENO, `select create_invite($1::uuid,'enc-plata@x.com','manager') t`, [org])).rows[0].t
  await asUser(db, ENC, `select accept_invite($1)`, [tok])
  // El Encargado carga un gasto y una entrega; el Dueño carga precios.
  const r1 = await push(ENC, [
    { op: 'p1', entity: 'gasto', id: id(1), hlc: H(1), set: { fecha: '2026-12-10', cu: id(9), cat: 'combustible', desc: 'Gasoil', monto: 85000, moneda: 'ARS' } },
    { op: 'p2', entity: 'entrega', id: id(2), hlc: H(2), set: { fecha: '2026-12-10', cu: id(9), comprador: 'Empaque', bins: 10, kg: 4000, precio: null, moneda: 'ARS', estado: 'enviada' } },
  ])
  expect(r1.r.rejected).toEqual([])
  const r2 = await push(DUENO, [
    { op: 'p3', entity: 'entrega', id: id(2), hlc: H(3), set: { precio: 450 } },
    { op: 'p4', entity: 'producto', id: id(3), hlc: H(4), set: { n: 'Cobre', d: 2, u: 'kg/ha', pr: 9000, prm: 'ARS' } },
    { op: 'p5', entity: 'cuadrilla', id: id(4), hlc: H(5), set: { n: 'Cuadrilla 1', personas: 8, tarifa: 1500, activa: true } },
    { op: 'p6', entity: 'riegocfg', id: id(5), hlc: H(6), set: { finca_id: id(9), costoM3: 12, m3m: 'ARS', met: 'goteo' } },
    { op: 'p7', entity: 'precio', id: id(6), hlc: H(7), set: { esp: 'pera', p: 600, moneda: 'ARS' } },
    { op: 'p8', entity: 'fertilizante', id: id(7), hlc: H(8), set: { n: 'Urea', pr: 700 } },
  ])
  expect(r2.r.rejected).toEqual([])
})

describe('permiso verPlata', () => {
  it('solo el Dueño ve plata', () => {
    expect(can.verPlata('owner')).toBe(true)
    expect(can.verPlata('manager')).toBe(false)
  })
  it('los campos de plata de la app son los mismos que los de la base', async () => {
    const rows = (await db.query<{ name: string; campos_plata: string[] }>(`select name, campos_plata from entity_types where campos_plata is not null order by name`)).rows
    expect(Object.fromEntries(rows.map((r) => [r.name, r.campos_plata]))).toEqual(Object.fromEntries(Object.entries(CAMPOS_PLATA).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, [...v]])))
  })
})

describe('sync_pull sin plata para el Encargado', () => {
  it('el Dueño baja todo', async () => {
    const p = await pull(DUENO)
    expect(rec(p, 1).fields.monto).toBe(85000)
    expect(rec(p, 2).fields.precio).toBe(450)
    expect(rec(p, 3).fields.pr).toBe(9000)
    expect(rec(p, 4).fields.tarifa).toBe(1500)
    expect(rec(p, 5).fields.costoM3).toBe(12)
    expect(rec(p, 6).fields.p).toBe(600)
    expect(rec(p, 7).fields.pr).toBe(700)
  })
  it('el Encargado baja los mismos registros, sin los montos ni sus relojes', async () => {
    const p = await pull(ENC), d = await pull(DUENO)
    expect(p.records.map((x: any) => x.id)).toEqual(d.records.map((x: any) => x.id))
    expect(rec(p, 1).fields).toEqual({ fecha: '2026-12-10', cu: id(9), cat: 'combustible', desc: 'Gasoil', moneda: 'ARS' })   // aunque el gasto lo cargó él
    expect(rec(p, 1).clocks.monto).toBeUndefined()
    expect(rec(p, 2).fields.precio).toBeUndefined(); expect(rec(p, 2).fields.kg).toBe(4000); expect(rec(p, 2).fields.estado).toBe('enviada')
    expect(rec(p, 3).fields.pr).toBeUndefined(); expect(rec(p, 3).fields.n).toBe('Cobre')
    expect(rec(p, 4).fields.tarifa).toBeUndefined(); expect(rec(p, 4).fields.personas).toBe(8)
    expect(rec(p, 5).fields.costoM3).toBeUndefined(); expect(rec(p, 5).fields.met).toBe('goteo')
    expect(rec(p, 6).fields.p).toBeUndefined()
    expect(rec(p, 7).fields.pr).toBeUndefined()
  })
  it('el Encargado puede seguir escribiendo plata (cargar el monto) sin pisar lo demás', async () => {
    const r = await push(ENC, [{ op: 'p9', entity: 'entrega', id: id(2), hlc: H(9), set: { estado: 'recibida' } }])
    expect(r.r.applied).toEqual(['p9'])
    expect(rec(await pull(DUENO), 2).fields).toMatchObject({ precio: 450, estado: 'recibida' })
  })
})

describe('lectura directa y Piche', () => {
  it('el Encargado no lee `records` directo; el Dueño sí', async () => {
    expect((await asUser(db, ENC, `select count(*)::int n from records where org_id = $1`, [org])).rows[0]).toEqual({ n: 0 })
    expect(((await asUser(db, DUENO, `select count(*)::int n from records where org_id = $1`, [org])).rows[0] as any).n).toBe(7)
  })
  it('leer_registros: el Dueño con plata, el Encargado sin, otro usuario nada', async () => {
    const leer = async (uid: string, ent: string) => ((await asUser(db, uid, `select leer_registros($1::uuid, $2) r`, [org, ent])).rows[0] as any).r
    expect((await leer(DUENO, 'gasto'))[0].fields.monto).toBe(85000)
    expect((await leer(ENC, 'gasto'))[0].fields).not.toHaveProperty('monto')
    expect((await leer(ENC, 'gasto'))[0].fields.desc).toBe('Gasoil')
    await expect(leer(OTRO, 'gasto')).rejects.toThrow(/forbidden/)
    await expect(asUser(db, null, `select leer_registros($1::uuid, 'gasto')`, [org])).rejects.toThrow()
  })
  it('un usuario no puede llamar las auxiliares de plata con otra empresa para espiar', async () => {
    expect(((await asUser(db, OTRO, `select private.ve_plata($1::uuid) v`, [org])).rows[0] as any).v).toBe(false)
  })
})

describe('reportes sin plata', () => {
  it('sin plata, la tabla de entregas no trae precio ni moneda', () => {
    const base = { temp: '2026/27', fincas: [{ id: 'a', f: { n: 'Lote 1', dest: 'mercado_interno', cols: 1, rows: 1 } as any }], curas: [], cosechas: [], riegos: [], prods: {},
      entregas: [{ id: 'e', f: { fecha: '2026-12-10', cu: 'a', dest: 'mercado_interno', comprador: 'Empaque', remito: '1', bins: 2, kg: 800, precio: 450, moneda: 'ARS', estado: 'enviada' } as any }] }
    const con = cuaderno(base).find((t) => t.titulo === 'Entregas')!, sin = cuaderno({ ...base, plata: false }).find((t) => t.titulo === 'Entregas')!
    expect(con.cols).toContain('Precio/kg')
    expect(sin.cols).not.toContain('Precio/kg'); expect(sin.cols).not.toContain('Moneda')
    expect(sin.filas[0]).not.toContain(450)
    expect(sin.filas[0].length).toBe(sin.cols.length)
  })
})
