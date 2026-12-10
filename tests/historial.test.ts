import { describe, it, expect } from 'vitest'
import { haNeta, historialCuadro, kgDelCuadro, resumenCuadro, temporadasDelCuadro, validarHaNeta, type DatosHistorial } from '../src/domain/historial'
import { haTratadas } from '../src/domain/aplicacion'
import { haFertilizadas } from '../src/domain/fertilizacion'
import type { Cosecha, Cuadro, Curacion, Fertilizacion, Finca, Monitoreo, Riego, Tarea, Trampa } from '../src/domain/types'

const cuadro = (id: string, i: number, ha: number, extra: Partial<Cuadro> = {}) => ({ id, f: { finca_id: 'a', i, j: 0, ha, esp: 'manzana', var: 'Red Delicious', anio: 2015, dens: 2000, estado: 'produccion', nota: '', ...extra } as Cuadro })
const cuadros = [cuadro('q1', 0, 2, { han: 1.8 }), cuadro('q2', 1, 3), { id: 'pas', f: { ...cuadro('pas', 2, 0).f, tipo: 'pasillo' } }, { id: 'z', f: { ...cuadro('z', 0, 5).f, finca_id: 'b' } }]
const fincas = [{ id: 'a', f: { n: 'La Loma', dest: 'exportacion', cols: 3, rows: 1 } as Finca }]

const base: DatosHistorial = {
  cuadros, dest: 'exportacion', productos: { p1: { n: 'Carbaryl', t: 'Insecticida', c: 7, e: 14, d: 1, u: 'L/ha', pr: null } }, fertilizantes: {},
  curas: [
    { id: 'c1', f: { fecha: '2026-11-20', cu: ['a'], items: [{ p: 'p1', dosis: 1.5, plaga: 'Carpocapsa', car: { n: 'Carbaryl', c: 7, e: 14 } }], nota: '', caldo: 1500, apl: 'Pedro' } as Curacion },
    { id: 'c2', f: { fecha: '2026-11-25', cu: ['a'], cuadros: { a: ['q2'] }, items: [{ p: 'p1', dosis: 1 }], nota: '' } as Curacion },
    { id: 'c3', f: { fecha: '2026-11-26', cu: ['b'], items: [{ p: 'p1', dosis: 1 }], nota: '' } as Curacion },
  ],
  ferts: [{ id: 'f1', f: { fecha: '2026-10-01', cu: ['a'], cuadros: { a: ['q1'] }, met: 'fertirriego', nota: '', items: [{ p: 'u', dosis: 100, g: { n: 'Urea', N: 46, P: 0, K: 0, u: 'kg/ha' } }] } as Fertilizacion }],
  riegos: [
    { id: 'r1', f: { cu: 'a', fecha: '2026-11-10', horas: 10, m3: 500, mm: 10, cuadros: ['q1', 'q2'], det: { q1: 200, q2: 300 } } as Riego },
    { id: 'r2', f: { cu: 'a', fecha: '2026-11-12', horas: 5, m3: 100, mm: 2 } as Riego },   // riego viejo, sin det: se reparte por superficie
  ],
  trampas: [{ id: 't1', f: { n: 'T1', finca_id: 'a', plaga: 'carpocapsa', cuadro: 'q1', inst: '2026-11-04', umbral: 3 } as Trampa }],
  mons: [
    { id: 'm1', f: { fecha: '2026-11-08', cu: 'a', nota: '', lect: [{ t: 't1', n: 7 }], fen: [{ esp: 'manzana', est: 'F', et: 'Plena flor' }] } as Monitoreo },
    { id: 'm2', f: { fecha: '2026-11-09', cu: 'a', nota: '', obs: [{ plaga: 'pulgon', org: 'brotes', rev: 50, con: 5, cuadros: ['q2'] }] } as Monitoreo },
  ],
  cosechas: [
    { id: 'k1', f: { cu: 'a', fecha: '2027-02-01', dest: 'exportacion', n: 10, kgBin: 400, carencia: null } as Cosecha },
    { id: 'k2', f: { cu: 'a', fecha: '2027-02-05', dest: 'exportacion', n: 4, kgBin: 400, carencia: { motivo: 'Pedido urgente', libre: '2027-02-06' }, cuadros: ['q1'] } as Cosecha },
  ],
  tareas: [{ id: 'ta', f: { t: 'Podar', cu: 'a', fecha: '2026-08-01', hecha: false, cuadros: ['q1'] } as Tarea }],
}

describe('superficie neta y bruta', () => {
  it('la neta es lo plantado; sin cargar (o mayor que la bruta) se usa la bruta', () => {
    expect(haNeta({ ha: 2, han: 1.8 })).toBe(1.8)
    expect(haNeta({ ha: 2 })).toBe(2)
    expect(haNeta({ ha: 2, han: null })).toBe(2)
    expect(haNeta({ ha: 2, han: 3 })).toBe(2)
  })
  it('valida que la neta no pase a la bruta', () => {
    expect(validarHaNeta(null, 2)).toBeNull()
    expect(validarHaNeta(1.5, 2)).toBeNull()
    expect(validarHaNeta(2.5, 2)).toMatch(/no puede ser mayor/)
    expect(validarHaNeta(0, 2)).toMatch(/mayor que 0/)
  })
  it('las ha tratadas y fertilizadas de los cuadros elegidos usan la neta; los elementos del plano no suman', () => {
    const cura = { fecha: '2026-11-01', cu: ['a'], items: [], nota: '', cuadros: { a: ['q1', 'q2'] } } as Curacion
    expect(haTratadas(cura, 'a', fincas, cuadros)).toBeCloseTo(4.8)
    expect(haFertilizadas(base.ferts[0].f, 'a', fincas, cuadros)).toBeCloseTo(1.8)
    expect(haTratadas({ ...cura, cuadros: {} }, 'a', fincas, cuadros)).toBeCloseTo(4.8)
  })
})

describe('historial del cuadro', () => {
  const ev = historialCuadro('q1', base, '2026-11-22')
  it('junta lo de toda la finca y lo de este cuadro, sin lo de otros cuadros ni otras fincas, del más nuevo al más viejo', () => {
    expect(ev.map((e) => `${e.tipo}:${e.id}`)).toEqual(['cosecha:k2', 'cosecha:k1', 'cura:c1', 'riego:r2', 'riego:r1', 'monitoreo:m1', 'fert:f1', 'tarea:ta'])
  })
  it('marca lo que se cargó para toda la finca', () => {
    expect(ev.find((e) => e.id === 'c1')!.toda).toBe(true)
    expect(ev.find((e) => e.id === 'f1')!.toda).toBe(false)
    expect(ev.find((e) => e.id === 'm1')!.toda).toBe(false)   // la trampa está en este cuadro
  })
  it('la cura dice el producto, la plaga y hasta cuándo dura la carencia (exportación usa la más larga)', () => {
    const c = ev.find((e) => e.id === 'c1')!
    expect(c.detalle[0]).toBe('Carbaryl 1,5 L/ha (Carpocapsa)')
    expect(c.detalle).toContain('En carencia hasta el 04/12/2026')
  })
  it('riego: los m³ del cuadro salen de det o se reparten por superficie', () => {
    expect(ev.find((e) => e.id === 'r1')!.detalle[0]).toBe('10 h · 200 m³ en este cuadro · 10 mm')
    expect(ev.find((e) => e.id === 'r2')!.detalle[0]).toBe('5 h · 40 m³ en este cuadro · 2 mm')
  })
  it('monitoreo: la trampa del cuadro con capturas por semana y aviso de umbral, y la fenología del cultivo', () => {
    const m = ev.find((e) => e.id === 'm1')!
    expect(m.detalle[0]).toMatch(/^Trampa T1 \(Carpocapsa\): 7 capturas, 12,3 por semana/)
    expect(m.detalle).toContain('Estado fenológico: Plena flor')
    expect(m.alerta).toMatch(/umbral de 3/)
    expect(historialCuadro('q2', base, '2026-11-22').find((e) => e.id === 'm1')!.detalle).toEqual(['Estado fenológico: Plena flor'])
  })
  it('cosecha: kilos del cuadro repartidos por superficie y aviso si fue en carencia', () => {
    expect(kgDelCuadro(base.cosechas[0].f, 'q1', cuadros)).toBe(1600)
    expect(kgDelCuadro(base.cosechas[0].f, 'q2', cuadros)).toBe(2400)
    expect(kgDelCuadro(base.cosechas[1].f, 'q2', cuadros)).toBe(0)
    expect(ev.find((e) => e.id === 'k2')!.alerta).toMatch(/Pedido urgente/)
  })
  it('tarea pendiente con fecha pasada queda vencida', () => {
    expect(ev.find((e) => e.id === 'ta')!.alerta).toBe('Vencida')
  })
  it('un cuadro que no existe no tiene historial', () => {
    expect(historialCuadro('nada', base, '2026-11-22')).toEqual([])
  })
})

describe('resumen de la temporada del cuadro', () => {
  it('suma curas, N-P-K, agua y kilos, con kg por ha neta', () => {
    const r = resumenCuadro('q1', base, '2026/27')
    expect(r).toMatchObject({ curas: 1, fertilizaciones: 1, riegos: 2, monitoreos: 1, cosechas: 2, m3: 240, mm: 12, horas: 15, kg: 3200, kgHa: 1778 })
    expect(r.npk).toEqual({ N: 46, P: 0, K: 0, incompleto: false })
  })
  it('otra temporada queda en cero', () => {
    expect(resumenCuadro('q1', base, '2025/26')).toMatchObject({ curas: 0, kg: 0, kgHa: null })
  })
  it('temporadas con datos, siempre con la actual', () => {
    expect(temporadasDelCuadro(historialCuadro('q1', base, '2026-11-22'), '2027-08-01')).toEqual(['2027/28', '2026/27'])
  })
})
