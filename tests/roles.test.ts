import { describe, it, expect, beforeAll } from 'vitest'
import { makeDb, asUser, setEmail } from './pg-harness'
import { PERMISOS_ROL, ROLES_NUEVOS } from '../src/plans/roles'

// Roles nuevos (agrónomo y agrimensor): el servidor aplica public.rol_permisos; Dueño y Encargado siguen igual.
const DUENO = 'b1111111-1111-1111-1111-111111111111'
const ENC = 'b2222222-2222-2222-2222-222222222222'
const AGRO = 'b3333333-3333-3333-3333-333333333333'
const AGRI = 'b4444444-4444-4444-4444-444444444444'
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
let reloj = 0
const H = () => `${String(1000 + ++reloj).padStart(13, '0')}-00000-nodoR`

let db: Awaited<ReturnType<typeof makeDb>>, org: string
let opN = 0
const push = async (uid: string, ops: any[]) => {
  const conOp = ops.map((o) => ({ op: `r${++opN}`, hlc: H(), ...o }))
  return ((await asUser(db, uid, `select sync_push($1::uuid, $2::jsonb) r`, [org, JSON.stringify(conOp)])).rows[0] as any).r
}
const pull = async (uid: string) => ((await asUser(db, uid, `select sync_pull($1::uuid, 0, 1000) r`, [org])).rows[0] as any).r
const tipos = (p: any) => [...new Set(p.records.map((r: any) => r.entity))].sort()
const ok = (r: any) => expect(r.rejected).toEqual([])
const prohibido = (r: any) => expect(r.rejected.map((x: any) => x.reason)).toEqual(['role_forbidden'])

async function invitar(uid: string, email: string, rol: string) {
  setEmail(uid, email)
  const tok = (await asUser(db, DUENO, `select create_invite($1::uuid, $2, $3::public.org_role) t`, [org, email, rol])).rows[0].t
  await asUser(db, uid, `select accept_invite($1)`, [tok])
}

beforeAll(async () => {
  db = await makeDb()
  org = (await asUser(db, DUENO, `select create_org('Finca Roles') id`)).rows[0].id
  await invitar(ENC, 'enc-roles@x.com', 'manager')
  await invitar(AGRO, 'agro@x.com', 'agronomo')
  await invitar(AGRI, 'agri@x.com', 'agrimensor')
  ok(await push(DUENO, [
    { entity: 'finca', id: id(1), set: { n: 'La Esperanza', dest: 'exportacion', cols: 4, rows: 3 } },
    { entity: 'cuadro', id: id(2), set: { finca_id: id(1), i: 0, j: 0, ha: 2, esp: 'pera', var: 'Williams', anio: 2010, dens: 1000, estado: 'produccion', nota: '' } },
    { entity: 'gasto', id: id(3), set: { fecha: '2026-12-11', cu: id(1), cat: 'combustible', desc: 'Gasoil', monto: 1000, moneda: 'ARS' } },
    { entity: 'curacion', id: id(4), set: { fecha: '2026-12-11', cu: [id(2)], items: [], nota: '' } },
  ]))
})

describe('la app y la base dicen lo mismo', () => {
  it('PERMISOS_ROL es igual a public.rol_permisos', async () => {
    const filas = (await db.query<any>(`select role::text, entity, lee, crea, borra, campos from public.rol_permisos order by 1, 2`)).rows
    const app = ROLES_NUEVOS.flatMap((r) => Object.entries(PERMISOS_ROL[r]).map(([entity, p]) => ({ role: r, entity, lee: true, crea: p.crea, borra: p.borra, campos: p.campos })))
      .sort((a, b) => (a.role + a.entity < b.role + b.entity ? -1 : 1))
    expect(filas).toEqual(app)
  })
})

describe('Ingeniero agrónomo', () => {
  it('firma recetas y carga curas, productos, monitoreo y tareas', async () => {
    ok(await push(AGRO, [
      { entity: 'receta', id: id(10), set: { fecha: '2026-12-11', cu: id(1), cuadros: [id(2)], items: [{ p: 'Cobre', dosis: 2 }], motivo: 'Carpocapsa', firma: { u: AGRO, n: 'Ing. Pérez', f: '2026-12-11' }, mat: 'MP 1234' } },
      { entity: 'curacion', id: id(11), set: { fecha: '2026-12-11', cu: [id(2)], items: [], nota: '' } },
      { entity: 'producto', id: id(12), set: { n: 'Cobre', t: 'fungicida', c: 7, e: 14, d: 2, u: 'kg/ha', pr: null } },
      { entity: 'monitoreo', id: id(13), set: { fecha: '2026-12-11', cu: id(1), nota: '' } },
      { entity: 'tarea', id: id(14), set: { t: 'Revisar trampas', cu: id(1), fecha: '2026-12-12', hecha: false } },
    ]))
  })
  it('completa cómo está plantado el cuadro, pero no la superficie ni crea cuadros o fincas', async () => {
    ok(await push(AGRO, [{ entity: 'cuadro', id: id(2), set: { pie: 'Franco', cond: 'Espaldera' } }]))
    prohibido(await push(AGRO, [{ entity: 'cuadro', id: id(2), set: { ha: 3 } }]))
    prohibido(await push(AGRO, [{ entity: 'cuadro', id: id(20), set: { finca_id: id(1), estado: 'joven' } }]))
    prohibido(await push(AGRO, [{ entity: 'finca', id: id(21), set: {} }]))
    prohibido(await push(AGRO, [{ entity: 'cuadro', id: id(2), del: true }]))
  })
  it('no carga plata ni lo que no es suyo (gastos, entregas, aprobar labores)', async () => {
    prohibido(await push(AGRO, [{ entity: 'gasto', id: id(22), set: { monto: 5 } }]))
    prohibido(await push(AGRO, [{ entity: 'entrega', id: id(23), set: { kg: 5 } }]))
    prohibido(await push(AGRO, [{ entity: 'servicio_ok', id: id(24), set: { estado: 'aprobado' } }]))
  })
  it('baja solo lo técnico: sin gastos, entregas ni precios', async () => {
    const p = await pull(AGRO)
    expect(tipos(p)).toEqual(['cuadro', 'curacion', 'finca', 'monitoreo', 'producto', 'receta', 'tarea'])
  })
  it('Piche tampoco le muestra gastos', async () => {
    const r = (await asUser(db, AGRO, `select leer_registros($1::uuid, 'gasto') r`, [org])).rows[0] as any
    expect(r.r).toEqual([])
    const c = (await asUser(db, AGRO, `select leer_registros($1::uuid, 'curacion') r`, [org])).rows[0] as any
    expect(c.r.length).toBe(2)
  })
})

describe('Agrimensor', () => {
  it('corrige el plano y la superficie del cuadro y certifica la medición', async () => {
    ok(await push(AGRI, [{ entity: 'cuadro', id: id(2), set: { ha: 2.1, han: 1.9, w: 2, med: { u: AGRI, n: 'Agrim. Gómez', f: '2026-12-11' } } }]))
    ok(await push(AGRI, [{ entity: 'finca', id: id(1), set: { geo: [[-39, -68], [-39.1, -68], [-39.1, -68.1]], ha: 12 } }]))
  })
  it('no toca variedad, cultivo ni nombre de la finca, ni crea o borra', async () => {
    prohibido(await push(AGRI, [{ entity: 'cuadro', id: id(2), set: { var: 'Packham' } }]))
    prohibido(await push(AGRI, [{ entity: 'finca', id: id(1), set: { n: 'Otra' } }]))
    prohibido(await push(AGRI, [{ entity: 'cuadro', id: id(30), set: { ha: 1 } }]))
    prohibido(await push(AGRI, [{ entity: 'curacion', id: id(31), set: { nota: '' } }]))
  })
  it('baja solo fincas y cuadros', async () => {
    expect(tipos(await pull(AGRI))).toEqual(['cuadro', 'finca'])
  })
})

describe('Dueño y Encargado siguen igual', () => {
  it('el Encargado ve la receta pero no la puede cambiar ni crear', async () => {
    expect(tipos(await pull(ENC))).toContain('receta')
    prohibido(await push(ENC, [{ entity: 'receta', id: id(10), set: { motivo: 'otra' } }]))
    prohibido(await push(ENC, [{ entity: 'receta', id: id(40), set: { motivo: 'x' } }]))
    ok(await push(ENC, [{ entity: 'curacion', id: id(41), set: { fecha: '2026-12-12', cu: [id(2)], items: [], nota: '', rec: id(10) } }]))
  })
  it('el Dueño baja todo', async () => {
    expect(tipos(await pull(DUENO))).toEqual(['cuadro', 'curacion', 'finca', 'gasto', 'monitoreo', 'producto', 'receta', 'tarea'])
  })
})
