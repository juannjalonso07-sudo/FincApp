import { describe, expect, it } from 'vitest'
import { aprobar, cuentas, estadoDe, montoDe, montoReconocido, okId, rechazar, servicioDeForm, tarifaSugerida, type FormServicio } from '../src/domain/servicios'
import { costosTemporada, type Datos } from '../src/domain/costos'
import type { Cuadro, Servicio, ServicioOk } from '../src/domain/types'

const yo = { u: 'u1', n: 'Juan', f: '2026-12-10' }
const S = (x: Partial<Servicio> = {}): Servicio => ({ fecha: '2026-11-20', cu: 'F', cuadros: [], prov: 'c1', labor: 'pulverizacion', u: 'ha', cant: 4, tarifa: 28000, moneda: 'ARS', ...x })
const form = (x: Partial<FormServicio> = {}): FormServicio => ({ fecha: '2026-12-01', cu: 'F', cuadros: [], prov: 'c1', provN: '', labor: 'poda', laborN: '', u: 'jornal', cant: '12', tarifa: '35.000', moneda: 'ARS', nota: '', ...x })

describe('labores de terceros', () => {
  it('del formulario: valida quién, labor, cantidad y tarifa; la tarifa es opcional', () => {
    expect(servicioDeForm(form(), '2026-12-10')).toEqual({ ok: { fecha: '2026-12-01', cu: 'F', cuadros: [], prov: 'c1', labor: 'poda', u: 'jornal', cant: 12, tarifa: 35000, moneda: 'ARS' } })
    expect(servicioDeForm(form({ tarifa: '' }), '2026-12-10')).toMatchObject({ ok: { tarifa: null } })
    expect(servicioDeForm(form({ prov: '', provN: ' Pulverizaciones  Pérez ' }), '2026-12-10')).toMatchObject({ ok: { prov: null, provN: 'Pulverizaciones Pérez' } })
    expect(servicioDeForm(form({ prov: '' }), '2026-12-10')).toHaveProperty('error')
    expect(servicioDeForm(form({ labor: 'otra' }), '2026-12-10')).toHaveProperty('error')
    expect(servicioDeForm(form({ cant: '0' }), '2026-12-10')).toHaveProperty('error')
    expect(servicioDeForm(form({ tarifa: 'abc' }), '2026-12-10')).toHaveProperty('error')
    expect(servicioDeForm(form({ fecha: '2026-12-11' }), '2026-12-10')).toHaveProperty('error')
    expect(servicioDeForm(form({ cant: '2,5', u: 'ha' }), '2026-12-10', { u: 'u2', n: 'Pedro' })).toMatchObject({ ok: { cant: 2.5, carg: { u: 'u2', n: 'Pedro' } } })
  })

  it('estados: pendiente → aprobada → pagada; si se corrige después de aprobar vuelve a estar por aprobar; lo pagado queda', () => {
    const s = S()
    expect(estadoDe(s, null)).toBe('pendiente')
    const ok = aprobar('id1', s, yo)!
    expect(ok).toMatchObject({ s: 'id1', estado: 'aprobado', monto: 112000, apr: yo })
    expect(estadoDe(s, ok)).toBe('aprobada'); expect(montoReconocido(s, ok)).toBe(112000)
    expect(estadoDe({ ...s, cant: 5 }, ok)).toBe('cambiada'); expect(montoReconocido({ ...s, cant: 5 }, ok)).toBeNull()
    const pag: ServicioOk = { ...ok, estado: 'pagado', pag: yo }
    expect(estadoDe({ ...s, cant: 5 }, pag)).toBe('pagada'); expect(montoReconocido({ ...s, cant: 5 }, pag)).toBe(112000)
    expect(estadoDe(s, { ...ok, estado: null })).toBe('pendiente')
    const { tarifa: _t, monto: _m, ...sinPlata } = ok   // como le llega al Encargado
    expect(estadoDe(s, sinPlata as ServicioOk)).toBe('aprobada'); expect(estadoDe({ ...s, cant: 5 }, sinPlata as ServicioOk)).toBe('cambiada')
    const r = rechazar('id1', s, yo, ' no se hizo ')
    expect(estadoDe(s, r)).toBe('rechazada'); expect(r.motivo).toBe('no se hizo'); expect(montoReconocido(s, r)).toBeNull()
    expect(aprobar('id1', S({ tarifa: null }), yo)).toBeNull()
    expect(montoDe({ cant: 3, tarifa: 1000.5 })).toBe(3001.5)
    expect(okId('0193a3b2-0000-7000-8000-000000000001')).toBe(okId('0193a3b2-0000-7000-8000-000000000001'))
  })

  it('tarifa sugerida: la última del mismo contratista, labor y unidad; si no, el pago por bin de la cuadrilla', () => {
    const cuad = [{ id: 'c1', f: { n: 'Los Álamos', jefe: '', personas: 8, tarifa: 3500, activa: true } }]
    const sv = [{ id: 'a', f: S({ fecha: '2026-10-01', tarifa: 25000 }) }, { id: 'b', f: S({ fecha: '2026-11-01', tarifa: 28000, moneda: 'USD' }) }]
    expect(tarifaSugerida(sv, cuad, 'c1', 'pulverizacion', 'ha')).toEqual({ tarifa: 28000, moneda: 'USD' })
    expect(tarifaSugerida(sv, cuad, 'c1', 'cosecha', 'bin')).toEqual({ tarifa: 3500, moneda: 'ARS' })
    expect(tarifaSugerida(sv, cuad, 'c1', 'poda', 'jornal')).toBeNull()
  })

  it('cuenta con cada contratista en la temporada', () => {
    const cuad = [{ id: 'c1', f: { n: 'Los Álamos', jefe: '', personas: 8, tarifa: null, activa: true } }]
    const sv = [{ id: 'a', f: S() }, { id: 'b', f: S({ cant: 1 }) }, { id: 'c', f: S({ cant: 2 }) }, { id: 'd', f: S({ prov: null, provN: 'Pérez', tarifa: null }) }, { id: 'e', f: S({ fecha: '2026-03-01' }) }]
    const oks = new Map([['b', aprobar('b', sv[1].f, yo)!], ['c', { ...aprobar('c', sv[2].f, yo)!, estado: 'pagado' as const }]])
    const r = cuentas(sv, oks, cuad, '2026/27')
    expect(r.map((x) => x.nombre)).toEqual(['Los Álamos', 'Pérez'])
    expect(r[0]).toMatchObject({ porAprobar: 1, montoPorAprobar: { ARS: 112000 }, aPagar: { ARS: 28000 }, pagado: { ARS: 56000 }, labores: 3 })
    expect(r[1]).toMatchObject({ porAprobar: 1, montoPorAprobar: {} })
  })

  it('en Costos solo cuenta lo aprobado o pagado, repartido por ha en los cuadros de la labor; lo pendiente se avisa', () => {
    const q = (id: string, ha: number) => ({ id, f: { finca_id: 'F', i: 0, j: 0, ha, esp: 'durazno', var: '', anio: 2015, dens: null, estado: 'produccion', nota: '' } as Cuadro })
    const sv = [{ id: 'a', f: S({ cuadros: ['a'] }) }, { id: 'b', f: S({ cant: 1 }) }, { id: 'c', f: S({ cant: 2, moneda: 'USD', tarifa: 50 }) }, { id: 'd', f: S({ tarifa: null }) }, { id: 'e', f: S() }]
    const oks = new Map<string, ServicioOk>([['a', aprobar('a', sv[0].f, yo)!], ['c', { ...aprobar('c', sv[2].f, yo)!, estado: 'pagado' }], ['e', rechazar('e', sv[4].f, yo, '')]])
    const d: Datos = { fincas: [{ id: 'F', f: { n: 'La Loma', dest: 'exportacion', cols: 2, rows: 1 } }], cuadros: [q('a', 3), q('b', 1)], curas: [], productos: {}, ferts: [], fertilizantes: {}, cosechas: [], cuadrillas: [], riegos: [], riegoCfg: [], entregas: [], gastos: [], servicios: sv, serviciosOk: oks }
    const r = costosTemporada(d, '2026/27'), F = r.fincas[0]
    expect(F.cuadros[0].costos.terceros).toEqual({ ARS: 112000, USD: 75 })   // la labor de 'a' entera + 3/4 de la de toda la finca
    expect(F.cuadros[1].costos.terceros).toEqual({ USD: 25 })
    expect(r.porCat.terceros).toEqual({ ARS: 112000, USD: 100 })
    expect(r.tercerosAPagar).toEqual({ ARS: 112000 }); expect(r.tercerosPagado).toEqual({ USD: 100 })
    expect(r.faltan).toMatchObject({ serviciosPorAprobar: 2, montoPorAprobar: { ARS: 28000 }, serviciosSinTarifa: 1 })
  })
})
