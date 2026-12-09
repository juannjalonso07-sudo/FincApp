import { describe, it, expect } from 'vitest'
import { FORM_VACIO, camposAplicacion, climaTexto, faltanDatos, formDeCura, haTratadas, numero, sugerenciaDeUltima, validarAplicacion } from '../src/domain/aplicacion'
import { cuaderno, csv } from '../src/domain/reportes'
import type { Cuadro, Curacion, Finca } from '../src/domain/types'

const finca = (id: string, ha?: number) => ({ id, f: { n: `Finca ${id}`, dest: 'mercado_interno' as const, cols: 2, rows: 1, ...(ha ? { ha } : {}) } as Finca })
const cuadro = (id: string, fincaId: string, i: number, ha: number) => ({ id, f: { finca_id: fincaId, i, j: 0, ha, esp: 'Manzana', var: 'Red', anio: 2010, dens: null, estado: 'produccion', nota: '' } as Cuadro })
const cura = (id: string, f: Partial<Curacion>) => ({ id, f: { fecha: '2026-11-01', cu: ['a'], items: [{ p: 'x', dosis: 2, car: { n: 'Mi producto', c: 7, e: 14 } }], nota: '', ...f } as Curacion })

describe('datos de la aplicación para el cuaderno de campo (SENASA / GlobalG.A.P.)', () => {
  it('lee números como los escribe la gente', () => {
    expect(numero('1500')).toBe(1500); expect(numero('1.500')).toBe(1.5); expect(numero('1.500,5')).toBe(1500.5); expect(numero('12,5')).toBe(12.5)
    expect(numero('')).toBeUndefined(); expect(numero('abc')).toBeUndefined()
  })
  it('guarda solo lo cargado y lo vuelve a leer igual', () => {
    expect(camposAplicacion(FORM_VACIO)).toEqual({})
    const f = { ...FORM_VACIO, hora: '07:30', apl: '  Juan   Pérez ', maq: 'Turbina', caldo: '1500', viento: '8', dir: 'SO', temp: '22,5', hum: '55', cielo: 'Soleado', resp: 'Ing. Agr. Ana', receta: 'R-12' }
    const c = camposAplicacion(f)
    expect(c).toEqual({ hora: '07:30', apl: 'Juan Pérez', maq: 'Turbina', caldo: 1500, clima: { viento: 8, dir: 'SO', temp: 22.5, hum: 55, cielo: 'Soleado' }, resp: 'Ing. Agr. Ana', receta: 'R-12' })
    expect(camposAplicacion(formDeCura(c))).toEqual(c)
  })
  it('explica los valores fuera de rango y acepta vacíos', () => {
    expect(validarAplicacion(FORM_VACIO)).toBeNull()
    expect(validarAplicacion({ ...FORM_VACIO, hum: '120' })).toMatch(/humedad/)
    expect(validarAplicacion({ ...FORM_VACIO, viento: 'mucho' })).toMatch(/viento/)
    expect(validarAplicacion({ ...FORM_VACIO, caldo: '0' })).toMatch(/caldo/)
    expect(validarAplicacion({ ...FORM_VACIO, hora: '25:00' })).toMatch(/hora/)
  })
  it('propone aplicador, máquina, responsable y caldo de la última cura, pero no el clima', () => {
    const s = sugerenciaDeUltima([cura('1', { fecha: '2026-10-01', apl: 'Viejo', caldo: 800 }), cura('2', { fecha: '2026-11-01', apl: 'Nuevo', maq: 'Turbina', clima: { viento: 5 } })])
    expect(s).toEqual({ ...FORM_VACIO, apl: 'Nuevo', maq: 'Turbina', caldo: '800' })
    expect(sugerenciaDeUltima([])).toEqual(FORM_VACIO)
  })
  it('avisa qué falta y arma el texto del clima', () => {
    expect(faltanDatos({})).toEqual(['quién aplicó', 'la máquina', 'el caldo por hectárea', 'el clima'])
    expect(faltanDatos({ apl: 'a', maq: 'b', caldo: 1000, clima: { cielo: 'Nublado' } })).toEqual([])
    expect(climaTexto({ viento: 8, dir: 'SO', temp: 22.5, hum: 55, cielo: 'Soleado' })).toBe('Viento 8 km/h del SO · 22,5 °C · HR 55 % · Soleado')
    expect(climaTexto(undefined)).toBe('')
  })
  it('calcula las hectáreas tratadas: cuadros elegidos, finca entera o suma de cuadros', () => {
    const fincas = [finca('a', 10), finca('b')], cuadros = [cuadro('q1', 'a', 0, 2), cuadro('q2', 'a', 1, 3.5), cuadro('q3', 'b', 0, 4)]
    expect(haTratadas(cura('1', { cuadros: { a: ['q2'] } }).f, 'a', fincas, cuadros)).toBe(3.5)
    expect(haTratadas(cura('1', {}).f, 'a', fincas, cuadros)).toBe(10)
    expect(haTratadas(cura('1', { cu: ['b'] }).f, 'b', fincas, cuadros)).toBe(4)
    expect(haTratadas(cura('1', { cu: ['c'] }).f, 'c', [finca('c')], [])).toBeUndefined()
  })
  it('el cuaderno de campo y el CSV llevan aplicador, máquina, caldo, clima y responsable', () => {
    const t = cuaderno({ temp: '2026/27', fincas: [finca('a', 4)], cuadros: [], cosechas: [], riegos: [], entregas: [], prods: {},
      curas: [cura('c', { hora: '07:30', apl: 'Juan Pérez', maq: 'Turbina', caldo: 1500, clima: { viento: 8, dir: 'SO' }, resp: 'Ing. Agr. Ana Pérez', receta: 'R-12' })] })[0]
    const v = (col: string) => t.filas[0][t.cols.indexOf(col)]
    expect(v('Aplicador')).toBe('Juan Pérez'); expect(v('Máquina')).toBe('Turbina'); expect(v('Caldo (L/ha)')).toBe(1500); expect(v('Ha tratadas')).toBe(4)
    expect(v('Caldo total (L)')).toBe(6000); expect(v('Clima')).toBe('Viento 8 km/h del SO'); expect(v('Responsable técnico')).toBe('Ing. Agr. Ana Pérez')
    expect(v('Receta')).toBe('R-12'); expect(v('Hora')).toBe('07:30')
    expect(csv(t)).toContain('Juan Pérez')
    // una cura vieja, sin estos datos, sale con las celdas vacías
    const vieja = cuaderno({ temp: '2026/27', fincas: [finca('a')], cuadros: [], cosechas: [], riegos: [], entregas: [], prods: {}, curas: [cura('v', {})] })[0]
    expect(vieja.filas[0][vieja.cols.indexOf('Aplicador')]).toBe(''); expect(vieja.filas[0][vieja.cols.indexOf('Caldo total (L)')]).toBe('')
  })
})

import { camposAplicacionCorreccion } from '../src/domain/aplicacion'
describe('corregir los datos de la aplicación', () => {
  it('lo que se borró se manda vacío para que el patch lo saque', () => {
    const f = { ...formDeCura({ apl: 'Juan Pérez', caldo: 1500, clima: { viento: 8 } }), caldo: '', viento: '' }
    expect(camposAplicacionCorreccion(f)).toEqual({ hora: '', apl: 'Juan Pérez', resp: '', receta: '', maq: '', caldo: null, clima: {} })
  })
  it('un caldo borrado (null) se toma como faltante y no se copia a la próxima cura', () => {
    expect(faltanDatos({ caldo: null })).toContain('el caldo por hectárea')
    expect(formDeCura({ caldo: null }).caldo).toBe('')
    expect(sugerenciaDeUltima([{ id: 'b', f: { fecha: '2026-12-02', cu: [], items: [], nota: '', caldo: null } }, { id: 'a', f: { fecha: '2026-12-01', cu: [], items: [], nota: '', caldo: 900 } }]).caldo).toBe('900')
  })
})
