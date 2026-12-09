import { describe, it, expect } from 'vitest'
import { asUser, makeDb, setEmail } from './pg-harness'

const A = '00000000-0000-4000-8000-0000000000a1', B = '00000000-0000-4000-8000-0000000000b1', C = '00000000-0000-4000-8000-0000000000c1'
type Db = Awaited<ReturnType<typeof makeDb>>
const usuario = (db: Db, id: string, email: string, nombre?: string) =>
  db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, nombre ? { full_name: nombre } : {}])
const miembros = async (db: Db, uid: string | null, org: string) =>
  (await asUser<{ user_id: string; role: string; nombre: string | null; email: string }>(db, uid, `select * from public.org_miembros($1)`, [org])).rows

describe('Equipo: nombres para asignar tareas', () => {
  it('un miembro ve a todo el equipo con nombre, rol y correo; el que no puso nombre viene sin nombre', async () => {
    const db = await makeDb()
    await usuario(db, A, 'juan@test.local', 'Juan'); await usuario(db, B, 'pedro@test.local')
    setEmail(B, 'pedro@test.local')
    const org = (await asUser<{ id: string }>(db, A, `select public.create_org('Finca') as id`)).rows[0].id
    const tok = (await asUser<{ t: string }>(db, A, `select public.create_invite($1, 'pedro@test.local', 'manager') as t`, [org])).rows[0].t
    await asUser(db, B, `select public.accept_invite($1)`, [tok])
    const esperado = [{ user_id: A, role: 'owner', nombre: 'Juan', email: 'juan@test.local' }, { user_id: B, role: 'manager', nombre: null, email: 'pedro@test.local' }]
    expect(await miembros(db, A, org)).toEqual(esperado)
    expect(await miembros(db, B, org)).toEqual(esperado)   // el Encargado también, para asignarle tareas al Dueño
  })

  it('alguien de otra empresa o sin sesión no ve nada, y la app no puede leer auth.users', async () => {
    const db = await makeDb(); await usuario(db, A, 'juan@test.local', 'Juan')
    const org = (await asUser<{ id: string }>(db, A, `select public.create_org('Finca') as id`)).rows[0].id
    await expect(miembros(db, C, org)).rejects.toThrow(/not_member/)
    await expect(miembros(db, null, org)).rejects.toThrow(/permission denied/)
    await expect(asUser(db, A, `select * from auth.users`)).rejects.toThrow(/permission denied/)
  })
})
