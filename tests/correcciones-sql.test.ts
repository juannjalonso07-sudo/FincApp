import { describe, it, expect, beforeAll } from 'vitest'
import { asUser, makeDb, setEmail } from './pg-harness'

const DUENO = '00000000-0000-4000-8000-0000000000d1', ENC = '00000000-0000-4000-8000-0000000000e1', OTRO = '00000000-0000-4000-8000-0000000000f1'
const CURA = '01900000-0000-7000-8000-000000000001', FINCA = '01900000-0000-7000-8000-000000000002'
const H = (n: number) => `${String(1700000000000 + n * 1000).padStart(13, '0')}-00000-dev1`
let db: Awaited<ReturnType<typeof makeDb>>, org: string
const push = async (uid: string, ops: unknown[]) => (await asUser(db, uid, `select public.sync_push($1::uuid, $2::jsonb) r`, [org, JSON.stringify(ops)])).rows[0].r
type Fila = { accion: string; user_id: string | null; cambios: Record<string, { antes: unknown; despues: unknown }>; entity: string }
const historial = async (uid: string | null, id = CURA) =>
  (await asUser<Fila>(db, uid, `select accion, user_id, cambios, entity from public.record_history where record_id = $1 order by at, accion`, [id])).rows

describe('historial de correcciones de curas (auditoría)', () => {
  beforeAll(async () => {
    setEmail(ENC, 'enc@test.local')
    db = await makeDb()
    org = (await asUser(db, DUENO, `select public.create_org('Finca') id`)).rows[0].id
    const tok = (await asUser(db, DUENO, `select public.create_invite($1::uuid, 'enc@test.local', 'manager') t`, [org])).rows[0].t
    await asUser(db, ENC, `select public.accept_invite($1)`, [tok])
  })

  it('registra quién cargó la cura, quién la corrigió (con antes y después) y quién la anuló', async () => {
    await push(DUENO, [{ op: 'f1', entity: 'finca', id: FINCA, hlc: H(1), set: { n: 'Los Álamos' } }])
    await push(ENC, [{ op: 'c1', entity: 'curacion', id: CURA, hlc: H(2), set: { fecha: '2026-12-01', cu: [FINCA], items: [{ p: 'x', dosis: 1 }], nota: '' } }])
    await push(DUENO, [{ op: 'c2', entity: 'curacion', id: CURA, hlc: H(3), set: { fecha: '2026-12-02', cu: [FINCA], items: [{ p: 'x', dosis: 1.5 }], nota: '' } }])
    await push(DUENO, [{ op: 'c3', entity: 'curacion', id: CURA, hlc: H(4), del: true }])
    const h = await historial(ENC)
    expect(h.map((x) => [x.accion, x.user_id])).toEqual([['alta', ENC], ['correccion', DUENO], ['anulacion', DUENO]])
    expect(h[1].cambios).toEqual({ fecha: { antes: '2026-12-01', despues: '2026-12-02' }, items: { antes: [{ p: 'x', dosis: 1 }], despues: [{ p: 'x', dosis: 1.5 }] } })
    expect(await historial(DUENO, FINCA)).toEqual([])   // las fincas no se registran
  })

  it('un cambio viejo que no gana en ningún campo no deja fila, ni se repite una op ya aplicada', async () => {
    const antes = (await historial(DUENO)).length
    await push(ENC, [{ op: 'c2', entity: 'curacion', id: CURA, hlc: H(3), set: { fecha: '2026-12-09' } }])
    await push(ENC, [{ op: 'c9', entity: 'curacion', id: CURA, hlc: H(1), set: { fecha: '2026-11-30' } }])
    expect((await historial(DUENO)).length).toBe(antes)
  })

  it('la app no puede escribir, cambiar ni borrar el historial, y otra empresa no lo ve', async () => {
    await expect(asUser(db, DUENO, `insert into public.record_history (org_id, record_id, entity, accion) values ($1, $2, 'curacion', 'alta')`, [org, CURA])).rejects.toThrow(/permission denied/)
    await expect(asUser(db, DUENO, `update public.record_history set user_id = null`)).rejects.toThrow(/permission denied/)
    await expect(asUser(db, DUENO, `delete from public.record_history`)).rejects.toThrow(/permission denied/)
    await expect(asUser(db, DUENO, `select private.registrar_historial()`)).rejects.toThrow()
    expect(await historial(OTRO)).toEqual([])
    await expect(historial(null)).rejects.toThrow(/permission denied/)
  })
})
