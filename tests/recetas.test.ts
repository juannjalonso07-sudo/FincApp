import { describe, it, expect } from 'vitest'
import { estadoReceta, recetasPendientes, responsableDeReceta, validarReceta } from '../src/domain/recetas'
import type { Curacion, Receta } from '../src/domain/types'

const receta = (id: string, f: Partial<Receta> = {}) => ({ id, f: { fecha: '2026-12-10', cu: 'finca', items: [{ p: 'cobre', dosis: 2 }], motivo: 'Carpocapsa', firma: { u: 'agro', n: 'Ing. Agr. Ana Pérez', f: '2026-12-10' }, ...f } as Receta })
const cura = (rec?: string) => ({ id: 'c' + rec, f: { fecha: '2026-12-11', cu: ['finca'], items: [], nota: '', ...(rec ? { rec } : {}) } as Curacion })

describe('recetas', () => {
  it('pendiente hasta que una cura la aplica', () => {
    expect(estadoReceta(receta('r1'), [], '2026-12-11')).toBe('pendiente')
    expect(estadoReceta(receta('r1'), [cura('r1')], '2026-12-11')).toBe('aplicada')
  })
  it('vence si pasa la fecha límite sin aplicarse; anulada si la retiran', () => {
    expect(estadoReceta(receta('r1', { hasta: '2026-12-10' }), [], '2026-12-11')).toBe('vencida')
    expect(estadoReceta(receta('r1', { anulada: true }), [], '2026-12-11')).toBe('anulada')
    expect(estadoReceta(receta('r1', { hasta: '2026-12-10' }), [cura('r1')], '2026-12-20')).toBe('aplicada')
  })
  it('lista las pendientes, la más vieja primero', () => {
    const l = recetasPendientes([receta('b', { fecha: '2026-12-11' }), receta('a', { fecha: '2026-12-09' }), receta('c')], [cura('c')], '2026-12-11')
    expect(l.map((r) => r.id)).toEqual(['a', 'b'])
  })
  it('responsable técnico con matrícula', () => {
    expect(responsableDeReceta(receta('r', { mat: 'MP 1234' }).f)).toBe('Ing. Agr. Ana Pérez, MP 1234')
    expect(responsableDeReceta(receta('r').f)).toBe('Ing. Agr. Ana Pérez')
  })
  it('valida lo mínimo para firmar', () => {
    expect(validarReceta({ ...receta('r').f, motivo: ' ' })).toMatch(/motivo/)
    expect(validarReceta({ ...receta('r').f, items: [] })).toMatch(/producto/)
    expect(validarReceta(receta('r').f)).toBeNull()
  })
})
