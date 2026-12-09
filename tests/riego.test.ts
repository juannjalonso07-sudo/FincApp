import { describe, expect, it } from 'vitest'
import { calcularRiego, cuadrosRegados, faltaSistema, m3PorCuadro, riegoManual, sistemaDe, validarSistema, type RiegoCfg } from '../src/domain/riego'
import type { Cuadro, Riego } from '../src/domain/types'

const cuadro = (id: string, f: Partial<Cuadro>) => ({ id, f: { finca_id: 'f', i: 0, j: 0, ha: 1, esp: 'durazno', var: '', anio: 2020, dens: 889, estado: 'produccion', nota: '', dh: 4.5, dp: 2.5, ...f } as Cuadro })

describe('riego calculado por horas', () => {
  it('goteo por planta: horas × ha × goteros × L/h', () => {
    // 2 goteros de 4 L/h × 889 plantas/ha = 7,112 m³/h/ha → 8 h en 2 ha = 113,8 m³; 0,71 mm/h → 5,7 mm
    const r = calcularRiego({ finca_id: 'f', met: 'goteo', gpp: 2, qg: 4 }, [cuadro('a', { ha: 2 })], 8)
    expect(r).toEqual({ ok: true, r: { m3: 113.8, mm: 5.7, m3ha: 56.9, ha: 2, det: { a: 113.8 }, met: 'goteo' } })
  })
  it('goteo por metro usa la distancia entre hileras', () => {
    // 1 gotero/m, 4 m entre hileras → 2500 goteros/ha × 2 L/h = 5 m³/h/ha
    const r = calcularRiego({ finca_id: 'f', met: 'goteo', gpm: 1, qg: 2 }, [cuadro('a', { dh: 4, dens: null })], 10)
    expect(r.ok && r.r.m3).toBe(50)
  })
  it('micro y aspersión', () => {
    expect((calcularRiego({ finca_id: 'f', met: 'micro', epp: 0.5, qg: 40 }, [cuadro('a', { dens: 500 })], 1) as any).r.m3).toBe(10)
    // 10 × 10 m → 100 aspersores/ha × 1000 L/h = 100 m³/h/ha
    expect((calcularRiego({ finca_id: 'f', met: 'aspersion', ax: 10, ay: 10, qg: 1000 }, [cuadro('a', { ha: 0.5 })], 2) as any).r.mm).toBe(20)
  })
  it('surco: el caudal se reparte por hectárea', () => {
    const r = calcularRiego({ finca_id: 'f', met: 'surco', caudal: 10 }, [cuadro('a', { ha: 1 }), cuadro('b', { ha: 3 })], 4)
    expect(r.ok && r.r).toMatchObject({ m3: 144, mm: 3.6, m3ha: 36, det: { a: 36, b: 108 } })
  })
  it('config vieja (solo caudal) da lo mismo que antes', () => {
    const r = calcularRiego({ finca_id: 'f', caudal: 10 } as RiegoCfg, [cuadro('a', { ha: 2 })], 4)
    expect(r.ok && { m3: r.r.m3, mm: r.r.mm }).toEqual({ m3: 144, mm: 7.2 })
  })
  it('un cuadro que riega distinto', () => {
    const cfg: RiegoCfg = { finca_id: 'f', met: 'surco', caudal: 10, por: { b: { met: 'goteo', gpp: 1, qg: 4 } } }
    const r = calcularRiego(cfg, [cuadro('a', {}), cuadro('b', { dens: 1000 })], 1)
    expect(r.ok && r.r).toMatchObject({ det: { a: 36, b: 4 }, met: 'mixto', m3: 40 })
  })
  it('avisa qué falta', () => {
    expect(calcularRiego(undefined, [cuadro('a', {})], 4)).toEqual({ ok: false, faltan: [{ cuadro: 'a', falta: ['cómo se riega'] }] })
    expect(faltaSistema({ met: 'goteo', gpp: 2, qg: 4 }, cuadro('a', { dens: null }).f)).toEqual(['las plantas por hectárea del cuadro'])
    expect(sistemaDe({ finca_id: 'f' }, 'a')).toBeNull()
  })
  it('valida rangos', () => {
    expect(validarSistema({ met: 'goteo', gpp: 2, qg: 4 })).toBeNull()
    expect(validarSistema({ met: 'goteo', gpp: 2, qg: 40 })).toMatch(/entre/)
    expect(validarSistema({ met: 'surco' })).toMatch(/caudal/)
  })
  it('a mano: m³ o mm', () => {
    expect(riegoManual(300, 'm3', 2)).toEqual({ m3: 300, mm: 15, m3ha: 150 })
    expect(riegoManual(15, 'mm', 2)).toEqual({ m3: 300, mm: 15, m3ha: 150 })
  })
  it('m³ por cuadro: usa det o reparte por superficie', () => {
    const cs = [cuadro('a', { ha: 1 }), cuadro('b', { ha: 3 }), cuadro('x', { tipo: 'pasillo', ha: 0 })]
    const viejo: Riego = { cu: 'f', fecha: '2026-12-01', horas: 4, m3: 100, mm: 2.5 }
    expect(cuadrosRegados(viejo, cs).map((c) => c.id)).toEqual(['a', 'b'])
    expect(m3PorCuadro(viejo, cs)).toEqual({ a: 25, b: 75 })
    expect(m3PorCuadro({ ...viejo, cuadros: ['b'] }, cs)).toEqual({ b: 100 })
    expect(m3PorCuadro({ ...viejo, det: { a: 60, b: 40 } }, cs)).toEqual({ a: 60, b: 40 })
  })
})
