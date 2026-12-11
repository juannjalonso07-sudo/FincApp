import { describe, expect, it } from 'vitest'
import { cantidadPorHa, costosTemporada, enMoneda, enPesos, historicoTemporadas, fmtMonto, gastoDeForm, porUnidad, temporadasCon, type Datos } from '../src/domain/costos'
import { fmtCorto, marcas } from '../src/app/CostosHistorico'
import type { Cuadro } from '../src/domain/types'

const q = (id: string, finca_id: string, ha: number, extra: Partial<Cuadro> = {}) => ({ id, f: { finca_id, i: 0, j: 0, ha, esp: 'durazno', var: '', anio: 2015, dens: null, estado: 'produccion', nota: '', ...extra } as Cuadro })
function base(): Datos {
  return {
    fincas: [{ id: 'F', f: { n: 'La Loma', dest: 'exportacion', cols: 3, rows: 1 } }, { id: 'G', f: { n: 'Sin cuadros', dest: 'mercado_interno', cols: 1, rows: 1, ha: 5 } }],
    cuadros: [q('a', 'F', 3), q('b', 'F', 1), q('pileta', 'F', 9, { tipo: 'pileta' })],
    curas: [], productos: {}, ferts: [], fertilizantes: {}, cosechas: [], cuadrillas: [], riegos: [], riegoCfg: [], entregas: [], gastos: [],
  }
}
const T = '2026/27'

describe('costos por cuadro', () => {
  it('cantidad por ha: L/ha y kg/ha directo; cc/hl y g/hl con el caldo', () => {
    expect(cantidadPorHa(2, 'L/ha')).toBe(2)
    expect(cantidadPorHa(150, 'cc/hl', 1500)).toBeCloseTo(2.25)   // 150 cc cada 100 L × 1500 L/ha = 2,25 L/ha
    expect(cantidadPorHa(150, 'cc/hl')).toBeNull()
  })

  it('cura en un cuadro: dosis × ha × precio; sin precio avisa; los elementos del plano no cuentan', () => {
    const d = base()
    d.productos = { p1: { n: 'Cobre', t: '', c: 7, e: 7, d: 2, u: 'kg/ha', pr: 5000 }, p2: { n: 'Sin precio', t: '', c: 1, e: 1, d: 1, u: 'L/ha', pr: null } }
    d.curas = [{ id: 'c1', f: { fecha: '2026-10-01', cu: ['F'], cuadros: { F: ['a'] }, items: [{ p: 'p1', dosis: 2 }, { p: 'p2', dosis: 1 }], nota: '' } },
      { id: 'c2', f: { fecha: '2026-03-01', cu: ['F'], items: [{ p: 'p1', dosis: 2 }], nota: '' } }]   // otra temporada
    const r = costosTemporada(d, T), F = r.fincas.find((f) => f.id === 'F')!
    expect(F.cuadros.map((x) => x.id)).toEqual(['a', 'b'])
    expect(F.cuadros[0].costos.agroquimicos).toEqual({ ARS: 30000 })   // 2 kg × 3 ha × 5000
    expect(F.cuadros[1].costo).toEqual({})
    expect(r.faltan.productos).toEqual(['p2'])
    expect(r.ha).toBe(4 + 5)
  })

  it('cura de la finca entera se reparte según las ha de cada cuadro; en finca sin cuadros queda sin repartir', () => {
    const d = base()
    d.productos = { p1: { n: 'Aceite', t: '', c: 0, e: 0, d: 5, u: 'cc/hl', pr: 1000, prm: 'ARS' } }
    d.curas = [{ id: 'c1', f: { fecha: '2026-08-01', cu: ['F', 'G'], items: [{ p: 'p1', dosis: 1000 }], caldo: 1000, nota: '' } }]   // 10 L/ha
    const r = costosTemporada(d, T), F = r.fincas[0], G = r.fincas[1]
    expect(F.cuadros.map((x) => x.costo.ARS)).toEqual([30000, 10000])
    expect(F.costo).toEqual({ ARS: 40000 })
    expect(G.costo).toEqual({ ARS: 50000 }); expect(G.sinRepartir).toEqual({ ARS: 50000 })
  })

  it('fertilización, cuadrilla, riego y gastos a mano; ingresos por kilos cosechados; resultado por moneda', () => {
    const d = base()
    d.fertilizantes = { u: { n: 'Urea', t: '', N: 46, P: 0, K: 0, d: 150, u: 'kg/ha', pr: 1000 } }
    d.ferts = [{ id: 'f1', f: { fecha: '2026-09-01', cu: ['F'], items: [{ p: 'u', dosis: 100 }], met: 'suelo', nota: '' } }]   // 100 kg × 4 ha × 1000
    d.cuadrillas = [{ id: 'q1', f: { n: 'Cuadrilla', jefe: '', personas: 8, tarifa: 2000, activa: true } }]
    d.cosechas = [{ id: 'k1', f: { cu: 'F', fecha: '2027-01-10', dest: 'exportacion', n: 30, kgBin: 400, carencia: null, cuadrilla: 'q1', cuadros: ['a'] } },
      { id: 'k2', f: { cu: 'F', fecha: '2027-01-12', dest: 'exportacion', n: 10, kgBin: 400, carencia: null, cuadros: ['b'] } }]
    d.riegoCfg = [{ id: 'rc', f: { finca_id: 'F', caudal: 10, costoM3: 10 } }]
    d.riegos = [{ id: 'r1', f: { cu: 'F', fecha: '2026-11-01', horas: 4, m3: 144, mm: 3.6 } }, { id: 'r2', f: { cu: 'G', fecha: '2026-11-01', horas: 4, m3: 100, mm: 2 } }]
    d.gastos = [{ id: 'g1', f: { fecha: '2026-12-01', cu: 'F', cat: 'combustible', desc: 'Gasoil', monto: 8000, moneda: 'ARS' } },
      { id: 'g2', f: { fecha: '2026-12-01', cu: 'F', cuadros: ['b'], cat: 'servicios', desc: 'Análisis de suelo', monto: 100, moneda: 'USD' } }]
    d.entregas = [{ id: 'e1', f: { fecha: '2027-01-15', cu: 'F', dest: 'exportacion', comprador: 'Empaque', remito: '', bins: 40, kg: 16000, precio: 1, moneda: 'USD', estado: 'liquidada' } },
      { id: 'e2', f: { fecha: '2027-01-20', cu: 'F', dest: 'exportacion', comprador: 'Empaque', remito: '', bins: 5, kg: 2000, precio: null, moneda: 'ARS', estado: 'enviada' } }]
    const r = costosTemporada(d, T), F = r.fincas[0], [a, b] = F.cuadros
    expect(a.costos.fertilizantes).toEqual({ ARS: 300000 }); expect(b.costos.fertilizantes).toEqual({ ARS: 100000 })
    expect(a.costos.mano_obra).toEqual({ ARS: 60000 }); expect(b.costos.mano_obra).toBeUndefined()
    expect(a.costos.riego).toEqual({ ARS: 1080 }); expect(b.costos.riego).toEqual({ ARS: 360 })
    expect(a.costos.combustible).toEqual({ ARS: 6000 }); expect(b.costos.servicios).toEqual({ USD: 100 })
    expect(a.kg).toBe(12000); expect(b.kg).toBe(4000)
    expect(a.ingreso).toEqual({ USD: 12000 }); expect(b.ingreso).toEqual({ USD: 4000 })
    expect(b.resultado).toEqual({ ARS: -(100000 + 360 + 2000), USD: 3900 })
    expect(F.cobrado).toEqual({ USD: 16000 }); expect(F.aCobrar).toEqual({})
    expect(r.faltan).toMatchObject({ entregasSinPrecio: 1, kgSinPrecio: 2000, riegoSinCosto: ['G'], cosechasSinTarifa: 0 })
    expect(r.porCat.fertilizantes).toEqual({ ARS: 400000 })
    expect(enPesos(b.resultado, null)).toBeNull(); expect(enPesos(b.resultado, 1000)).toBe(-102360 + 3900000)
    expect(porUnidad(F.costo, F.ha)!.ARS).toBeCloseTo((400000 + 60000 + 1440 + 8000) / 4)
  })

  it('temporadas con datos, formulario de gasto y formato', () => {
    const d = base(); d.gastos = [{ id: 'g', f: { fecha: '2025-08-01', cu: 'F', cat: 'otros', desc: 'x', monto: 1, moneda: 'ARS' } }]
    expect(temporadasCon(d, '2026-12-09')).toEqual(['2026/27', '2025/26'])
    const f = { cu: 'F', cuadros: [], fecha: '2026-12-01', cat: 'combustible' as const, desc: '  Gasoil  ', monto: '$ 12.500,50', moneda: 'ARS' as const, nota: '' }
    expect(gastoDeForm(f, '2026-12-09')).toEqual({ ok: { fecha: '2026-12-01', cu: 'F', cuadros: [], cat: 'combustible', desc: 'Gasoil', monto: 12500.5, moneda: 'ARS' } })
    expect(gastoDeForm({ ...f, monto: '0' }, '2026-12-09')).toHaveProperty('error')
    expect(gastoDeForm({ ...f, fecha: '2027-01-01' }, '2026-12-09')).toHaveProperty('error')
    expect(gastoDeForm({ ...f, cat: '' }, '2026-12-09')).toHaveProperty('error')
    expect(fmtMonto({ ARS: 1234567, USD: -50 })).toBe('$\u00a01.234.567 + −US$\u00a050')
  })
})

describe('costos entre temporadas', () => {
  it('bins por cuadro y por finca; historico por empresa, finca y cuadro, de la más vieja a la más nueva', () => {
    const d = base()
    d.cosechas = [{ id: 'k1', f: { cu: 'F', fecha: '2026-01-10', dest: 'exportacion', n: 20, kgBin: 400, carencia: null, cuadros: ['a', 'b'] } },
      { id: 'k2', f: { cu: 'F', fecha: '2027-01-10', dest: 'exportacion', n: 10, kgBin: 400, carencia: null, cuadros: ['a'] } }]
    d.gastos = [{ id: 'g1', f: { fecha: '2025-08-01', cu: 'F', cat: 'combustible', desc: 'Gasoil', monto: 4000, moneda: 'ARS' } },
      { id: 'g2', f: { fecha: '2026-08-01', cu: 'F', cuadros: ['a'], cat: 'servicios', desc: 'Asesor', monto: 30, moneda: 'USD' } }]
    const r = costosTemporada(d, '2025/26')
    expect(r.bins).toBe(20); expect(r.fincas[0].cuadros.map((q) => q.bins)).toEqual([15, 5])
    const todo = historicoTemporadas(d, ['2026/27', '2025/26'])
    expect(todo.map((p) => p.temporada)).toEqual(['2025/26', '2026/27'])
    expect(todo[0]).toMatchObject({ ha: 9, kg: 8000, bins: 20, costo: { ARS: 4000 } })
    const fin = historicoTemporadas(d, ['2025/26', '2026/27'], { finca: 'F' })
    expect(fin.map((p) => p.ha)).toEqual([4, 4])
    const a = historicoTemporadas(d, ['2025/26', '2026/27'], { finca: 'F', cuadro: 'a' })
    expect(a.map((p) => p.bins)).toEqual([15, 10]); expect(a[0].costo).toEqual({ ARS: 3000 }); expect(a[1].costo).toEqual({ USD: 30 })
    expect(historicoTemporadas(d, ['2025/26'], { finca: 'G' })[0]).toMatchObject({ ha: 5, kg: 0 })   // finca sin cuadros: usa sus ha
  })

  it('enMoneda: pesos y dólares se juntan solo con cotización', () => {
    expect(enMoneda({ ARS: 1000 }, 'ARS')).toBe(1000)
    expect(enMoneda({ ARS: 1000, USD: 1 }, 'ARS')).toBeNull()
    expect(enMoneda({ ARS: 1000, USD: 1 }, 'ARS', 1000)).toBe(2000)
    expect(enMoneda({ ARS: 1000 }, 'USD')).toBeNull()
    expect(enMoneda({ ARS: 1000, USD: 1 }, 'USD', 500)).toBe(3)
    expect(enMoneda({}, 'USD')).toBe(0)
  })

  it('marcas del eje redondas y montos cortos', () => {
    expect(marcas(0)).toEqual([0, 1])
    expect(marcas(730)).toEqual([0, 200, 400, 600, 800])
    expect(marcas(1_150_000)).toEqual([0, 500000, 1000000, 1500000])
    expect(fmtCorto(1_250_000, 'ARS')).toBe('$ 1,3 M')
    expect(fmtCorto(34_000, 'USD')).toBe('US$ 34 mil')
    expect(fmtCorto(8.25, 'bins')).toBe('8,3 bins')
  })
})
