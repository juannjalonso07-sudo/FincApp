import { describe, it, expect } from 'vitest'
import { camposFert, fertilizanteDeForm, FERTILIZANTE_VACIO, FORM_FERT_VACIO, grado, haFertilizadas, itemsDeFert, sugerenciaFert, unidadesFert, unidadesItem, validarFormFert } from '../src/domain/fertilizacion'
import { cuaderno } from '../src/domain/reportes'
import type { Fertilizacion, Fertilizante } from '../src/domain/types'

const urea: Fertilizante = { n: 'Urea', t: 'Granulado', N: 46, P: 0, K: 0, d: 150, u: 'kg/ha' }
const uan: Fertilizante = { n: 'UAN 32', t: 'Líquido', N: 32, P: 0, K: 0, d: 100, u: 'L/ha', dens: 1.32 }
const nk: Fertilizante = { n: 'Nitrato de potasio', t: 'Soluble', N: 13, P: 0, K: 46, d: 100, u: 'kg/ha' }

describe('fertilización: unidades de N-P₂O₅-K₂O', () => {
  it('kg/ha × % / 100', () => {
    expect(unidadesItem({ p: 'u', dosis: 100 }, urea)).toEqual({ N: 46, P: 0, K: 0 })
    expect(unidadesItem({ p: 'k', dosis: 50 }, nk)).toEqual({ N: 6.5, P: 0, K: 23 })
  })
  it('los líquidos se pasan a kg con la densidad; sin densidad no se puede calcular', () => {
    expect(unidadesItem({ p: 'x', dosis: 100 }, uan)).toEqual({ N: 42.24, P: 0, K: 0 })
    expect(unidadesItem({ p: 'x', dosis: 100 }, { ...uan, dens: null })).toBeNull()
  })
  it('la copia guardada en el ítem manda sobre el fertilizante actual', () => {
    expect(unidadesItem({ p: 'u', dosis: 100, g: { n: 'Urea vieja', N: 40, P: 0, K: 0, u: 'kg/ha' } }, urea)).toEqual({ N: 40, P: 0, K: 0 })
  })
  it('suma la fertilización entera y avisa si quedó algo sin calcular', () => {
    const t = unidadesFert({ items: [{ p: 'u', dosis: 100 }, { p: 'k', dosis: 100 }, { p: 'z', dosis: 5 }] }, { u: urea, k: nk })
    expect(t).toEqual({ N: 59, P: 0, K: 46, incompleto: true })
  })
  it('grado con coma decimal', () => expect(grado({ N: 15.5, P: 0, K: 0 })).toBe('15,5-0-0'))
})

describe('fertilización: formularios', () => {
  it('valida el fertilizante', () => {
    expect(fertilizanteDeForm({ ...FERTILIZANTE_VACIO })).toEqual({ error: 'Escribí el nombre del fertilizante.' })
    expect('error' in fertilizanteDeForm({ ...FERTILIZANTE_VACIO, n: 'X', N: '120', d: '1' })).toBe(true)
    expect('error' in fertilizanteDeForm({ ...FERTILIZANTE_VACIO, n: 'X', N: '60', P: '60', d: '1' })).toBe(true)
    expect('error' in fertilizanteDeForm({ ...FERTILIZANTE_VACIO, n: 'X', N: '46' })).toBe(true)
    expect(fertilizanteDeForm({ ...FERTILIZANTE_VACIO, n: ' Urea ', N: '46', d: '150' })).toEqual({ ok: { n: 'Urea', t: '', N: 46, P: 0, K: 0, d: 150, u: 'kg/ha' } })
    expect(fertilizanteDeForm({ ...FERTILIZANTE_VACIO, n: 'UAN', N: '32', d: '100', u: 'L/ha', dens: '1,32' })).toEqual({ ok: { n: 'UAN', t: '', N: 32, P: 0, K: 0, d: 100, u: 'L/ha', dens: 1.32 } })
  })
  it('pide el método y guarda solo lo cargado; al corregir vacía lo borrado', () => {
    expect(validarFormFert(FORM_FERT_VACIO)).toMatch(/fertirriego/)
    expect(validarFormFert({ ...FORM_FERT_VACIO, met: 'suelo', hora: '25:00' })).toMatch(/hora/)
    expect(camposFert({ ...FORM_FERT_VACIO, met: 'foliar', apl: '  Juan  Pérez ' })).toEqual({ met: 'foliar', apl: 'Juan Pérez' })
    expect(camposFert({ ...FORM_FERT_VACIO, met: 'foliar' }, true)).toEqual({ met: 'foliar', hora: '', apl: '', maq: '', resp: '' })
  })
  it('los ítems guardan dosis numérica y copia del grado; los ya guardados conservan la suya', () => {
    const g = { n: 'Vieja', N: 1, P: 2, K: 3, u: 'kg/ha' as const }
    expect(itemsDeFert([{ p: 'u', dosis: '120,5' }, { p: 'u', dosis: '1', g }], { u: urea })).toEqual([
      { p: 'u', dosis: 120.5, g: { n: 'Urea', N: 46, P: 0, K: 0, u: 'kg/ha' } }, { p: 'u', dosis: 1, g }])
  })
  it('propone método, aplicador y responsable de la última', () => {
    const xs = [{ id: '1', f: { fecha: '2026-11-01', met: 'suelo', apl: 'Ana' } }, { id: '2', f: { fecha: '2026-12-01', met: 'fertirriego', resp: 'Ing. B' } }] as any
    expect(sugerenciaFert(xs)).toEqual({ ...FORM_FERT_VACIO, met: 'fertirriego', apl: 'Ana', resp: 'Ing. B' })
  })
})

describe('fertilización en el cuaderno de campo', () => {
  const fincas = [{ id: 'a', f: { n: 'Lote 1', dest: 'exportacion' as const, cols: 2, rows: 1, ha: 10 } }]
  const cuadros = [{ id: 'q1', f: { finca_id: 'a', i: 0, j: 0, ha: 2, esp: 'durazno', var: '', anio: 2020, dens: null, estado: 'produccion' as const, nota: '' } }]
  const f: Fertilizacion = { fecha: '2026-12-01', cu: ['a'], cuadros: { a: ['q1'] }, met: 'fertirriego', nota: '', apl: 'Ana', items: [{ p: 'u', dosis: 100, g: { n: 'Urea', N: 46, P: 0, K: 0, u: 'kg/ha' } }] }
  it('hectáreas de los cuadros elegidos o de la finca', () => {
    expect(haFertilizadas(f, 'a', fincas, cuadros)).toBe(2)
    expect(haFertilizadas({ ...f, cuadros: {} }, 'a', fincas, cuadros)).toBe(10)
  })
  it('sale una fila por fertilizante con unidades y total', () => {
    const t = cuaderno({ temp: '2026/27', fincas, cuadros, curas: [], cosechas: [], riegos: [], entregas: [], prods: {}, ferts: [{ id: 'x', f }], fertilizantes: {} }).find((t) => t.titulo === 'Fertilizaciones')!
    expect(t.filas).toEqual([['01/12/2026', '', 'Lote 1', '1', 2, 'Fertirriego', 'Urea', '46-0-0', '100 kg/ha', '200 kg', 46, 0, 0, '', 'Ana', '', '']])
  })
})
