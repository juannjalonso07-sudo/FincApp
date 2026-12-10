import { describe, expect, it } from 'vitest'
import { OPCIONALES, cambiar, esOpcional, motivo, visible, type Estado } from '../src/app/secciones'

const e = (o: Partial<Estado> = {}): Estado => ({ prefs: {}, conDatos: new Set(), pro: false, ...o })

describe('menú a medida', () => {
  it('lo básico se ve siempre, aunque no haya nada cargado', () => {
    for (const k of ['inicio', 'mapa', 'fincas', 'curacion', 'cosecha', 'cuenta']) { expect(esOpcional(k)).toBe(false); expect(visible(k, e())).toBe(true) }
  })
  it('una empresa nueva arranca con el menú corto', () => {
    expect(OPCIONALES.filter((s) => visible(s.k, e())).map((s) => s.k)).toEqual([])
  })
  it('una sección con datos se prende sola (el productor grande no pierde nada)', () => {
    const x = e({ conDatos: new Set(['riegocfg', 'gasto']) })
    expect(motivo('riego', x)).toBe('datos'); expect(visible('costos', x)).toBe(true); expect(visible('tareas', x)).toBe(false)
  })
  it('Reportes aparece cuando ya hay curas o cosechas', () => {
    expect(visible('reportes', e({ conDatos: new Set(['curacion']) }))).toBe(true)
  })
  it('Mercado viene con el plan Pro', () => {
    expect(motivo('mercado', e({ pro: true }))).toBe('pro'); expect(visible('mercado', e())).toBe(false)
  })
  it('lo que elige el usuario gana sobre lo automático, y se puede volver a automático', () => {
    let p = cambiar({}, 'riego', 'off')
    expect(visible('riego', e({ prefs: p, conDatos: new Set(['riego']) }))).toBe(false)
    p = cambiar(p, 'tareas', 'on'); expect(motivo('tareas', e({ prefs: p }))).toBe('elegida')
    p = cambiar(p, 'riego', 'auto'); expect(p).toEqual({ tareas: 'on' })
  })
})
