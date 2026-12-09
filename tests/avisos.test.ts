import { describe, it, expect } from 'vitest'
import { PREF_INICIAL, alas, idDeClave, planAvisos, repartir, type DatosAvisos } from '../src/domain/avisos'

const on = { ...PREF_INICIAL, on: true }
const prods = { a: { n: 'Spinosad', t: '', c: 7, e: 10, d: 1, u: 'L/ha', pr: null } }
const finca = (id: string, n: string) => ({ id, f: { n, dest: 'mercado_interno' as const, cols: 3, rows: 3 } })
// Lunes 7/12/2026, 10 de la mañana (hora local del equipo).
const ahora = new Date(2026, 11, 7, 10, 0).getTime()
const base = (): DatosAvisos => ({
  prods, fincas: [finca('f1', 'Lote del río'), finca('f2', 'La Loma')],
  curas: [{ id: '01', f: { fecha: '2026-12-05', cu: ['f1'], items: [{ p: 'a', dosis: 1 }], nota: '' } }],   // libre el 12/12
  tareas: [
    { id: '30', f: { t: 'Podar', cu: null, fecha: '2026-12-01', hecha: false } },
    { id: '31', f: { t: 'Mallas', cu: 'f2', fecha: '2026-12-07', hecha: false } },
    { id: '32', f: { t: 'Atar', cu: null, fecha: '2026-12-09', hecha: false } },
    { id: '33', f: { t: 'Hecha', cu: null, fecha: '2026-12-09', hecha: true } },
  ],
  clima: { time: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'], tmin: [-3, 1.4, 8, -1, -5] },
})

describe('avisos al celular', () => {
  it('apagados no programan nada', () => {
    expect(planAvisos(base(), PREF_INICIAL, ahora)).toEqual([])
  })

  it('helada: la noche anterior a las 20, solo hasta 3 días y no la de hoy', () => {
    const h = planAvisos(base(), on, ahora).filter((a) => a.tipo === 'helada')
    expect(h.map((a) => a.clave)).toEqual(['helada:2026-12-08', 'helada:2026-12-10'])
    expect(h[0]).toMatchObject({ titulo: 'Riesgo de helada mañana', at: alas('2026-12-07', 20), tarde: true })
    expect(h[1]).toMatchObject({ titulo: 'Helada el jueves', at: alas('2026-12-09', 20), tarde: false })
    expect(h[1].cuerpo).toContain('-1 °C')
  })

  it('carencia: a las 7 del día que la finca queda libre', () => {
    const c = planAvisos(base(), on, ahora).filter((a) => a.tipo === 'carencia')
    expect(c).toEqual([expect.objectContaining({ titulo: 'Lote del río ya se puede cosechar', at: alas('2026-12-12', 7), ir: 'cosecha', fincaId: 'f1' })])
  })

  it('tareas: las de cada día a las 8 y un resumen de vencidas mañana', () => {
    const t = planAvisos(base(), on, ahora).filter((a) => a.tipo === 'tareas')
    // La de hoy ya pasó las 8: no se avisa tarde.
    expect(t.map((a) => a.titulo)).toEqual(['2 tareas vencidas', 'Para hoy: Atar'])
    expect(t[0]).toMatchObject({ at: alas('2026-12-08', 8), cuerpo: 'Podar · Mallas' })
    expect(t[1].at).toBe(alas('2026-12-09', 8))
  })

  it('tareas con responsable: las de otra persona del equipo no se avisan; la que me asignan, enseguida y una vez', () => {
    const d = base()
    d.yo = 'yo'
    d.tareas = [
      { id: '40', f: { t: 'Mía', cu: null, fecha: '2026-12-09', hecha: false, resp: { u: 'yo', n: 'Juan' }, asig: 'pedro' } },
      { id: '41', f: { t: 'De Pedro', cu: null, fecha: '2026-12-09', hecha: false, resp: { u: 'pedro', n: 'Pedro' }, asig: 'yo' } },
      { id: '42', f: { t: 'De la cuadrilla', cu: null, fecha: '2026-12-09', hecha: false, resp: { n: 'Don Ramón' } } },
      { id: '43', f: { t: 'Me la puse yo', cu: null, fecha: '2026-12-10', hecha: false, resp: { u: 'yo', n: 'Juan' }, asig: 'yo' } },
      { id: '44', f: { t: 'Vieja', cu: null, fecha: '2026-12-01', hecha: false, resp: { u: 'yo', n: 'Juan' }, asig: 'pedro' } },
    ]
    const t = planAvisos(d, on, ahora).filter((a) => a.tipo === 'tareas')
    expect(t.find((a) => a.clave.startsWith('tareas:2026-12-09'))?.cuerpo).toBe('Mía · De la cuadrilla')
    expect(t.some((a) => a.cuerpo.includes('De Pedro') || a.titulo.includes('De Pedro'))).toBe(false)
    const asig = t.filter((a) => a.clave.startsWith('asignada:'))
    expect(asig).toEqual([expect.objectContaining({ clave: 'asignada:40:yo', titulo: 'Te asignaron una tarea: Mía', cuerpo: 'Para el 9/12.', at: ahora, tarde: true })])
    // Sin usuario (modo local) se avisan todas, como antes.
    expect(planAvisos({ ...d, yo: null }, on, ahora).find((a) => a.clave.startsWith('tareas:2026-12-09'))?.cuerpo).toBe('Mía · De Pedro · De la cuadrilla')
  })

  it('una tarea hecha deja de avisarse', () => {
    const d = base(); d.tareas = d.tareas.map((t) => ({ ...t, f: { ...t.f, hecha: true } }))
    expect(planAvisos(d, on, ahora).filter((a) => a.tipo === 'tareas')).toEqual([])
  })

  it('respeta los tipos apagados', () => {
    const tipos = new Set(planAvisos({ ...base(), apk: '1.0.40' }, { ...on, helada: false, tareas: false }, ahora).map((a) => a.tipo))
    expect([...tipos].sort()).toEqual(['carencia', 'version'])
  })

  it('versión nueva: se avisa enseguida', () => {
    const v = planAvisos({ ...base(), apk: '1.0.40' }, on, ahora).find((a) => a.tipo === 'version')
    expect(v).toMatchObject({ clave: 'version:1.0.40', at: ahora, tarde: true })
  })

  it('repartir: no repite lo que ya salió y muestra lo atrasado una sola vez', () => {
    const plan = planAvisos({ ...base(), apk: '1.0.40' }, on, ahora)
    const r1 = repartir(plan, {}, {}, ahora)
    expect(r1.ahora.map((a) => a.clave)).toEqual(['version:1.0.40'])
    expect(r1.programar.some((a) => a.clave === 'helada:2026-12-08')).toBe(true)
    // A las 21 ya salió la helada programada para las 20 y la versión: no se repiten.
    const prog = Object.fromEntries(r1.programar.map((a) => [a.clave, a.at])), luego = new Date(2026, 11, 7, 21).getTime()
    const r2 = repartir(planAvisos({ ...base(), apk: '1.0.40' }, on, luego), prog, r1.enviados, luego)
    expect(r2.ahora).toEqual([])
    expect(r2.enviados['helada:2026-12-08']).toBeDefined()
  })

  it('helada que nunca se programó (app abierta tarde): sale enseguida', () => {
    const tarde = new Date(2026, 11, 7, 22).getTime()
    const r = repartir(planAvisos(base(), on, tarde), {}, {}, tarde)
    expect(r.ahora.map((a) => a.clave)).toEqual(['helada:2026-12-08'])
  })

  it('ids estables, positivos y de 31 bits', () => {
    const id = idDeClave('helada:2026-12-08')
    expect(id).toBe(idDeClave('helada:2026-12-08'))
    expect(id).toBeGreaterThan(0); expect(id).toBeLessThan(2 ** 31)
    expect(idDeClave('helada:2026-12-09')).not.toBe(id)
  })

  it('RUT: a las 9, 30 y 7 días antes y el día que vence; vencido, una vez', () => {
    const d = base(); d.fincas = [{ id: 'f1', f: { ...finca('f1', 'Lote del río').f, rutVto: '2026-12-20' } }, { id: 'f2', f: { ...finca('f2', 'La Loma').f, rutVto: '2026-11-30' } }, { id: 'f3', f: { ...finca('f3', 'El Alto').f, rutVto: '2027-01-07' } }]
    const r = planAvisos(d, on, ahora).filter((a) => a.tipo === 'rut')
    expect(r.map((a) => a.clave)).toEqual(['rut:f2:2026-11-30:vencido', 'rut:f3:2027-01-07:30', 'rut:f1:2026-12-20:7', 'rut:f1:2026-12-20:0', 'rut:f3:2027-01-07:7'])
    expect(r[1]).toMatchObject({ titulo: 'El RUT de El Alto vence en 30 días', at: alas('2026-12-08', 9), ir: 'fincas', fincaId: 'f3' })   // el del día 0 (7/1) se programa cuando quede a menos de 30 días
    expect(r[3]).toMatchObject({ titulo: 'Hoy vence el RUT de Lote del río', at: alas('2026-12-20', 9) })
    expect(r[0]).toMatchObject({ titulo: 'Venció el RUT de La Loma', tarde: true })
    expect(planAvisos(d, { ...on, rut: false }, ahora).some((a) => a.tipo === 'rut')).toBe(false)
  })
})
