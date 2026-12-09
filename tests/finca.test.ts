import { describe, expect, it } from 'vitest'
import { estadoRut, renspaValido, textoRut, ubicacionFinca } from '../src/domain/finca'
import { cuaderno } from '../src/domain/reportes'
import type { Finca } from '../src/domain/types'

const base: Finca = { n: 'La Esperanza', dest: 'exportacion', cols: 2, rows: 2 }

describe('datos de la finca', () => {
  it('estado del RUT según el vencimiento', () => {
    expect(estadoRut(undefined, '2026-12-09')).toBeNull()
    expect(estadoRut('', '2026-12-09')).toBeNull()
    expect(estadoRut('2027-06-01', '2026-12-09')).toMatchObject({ estado: 'vigente' })
    expect(estadoRut('2027-01-20', '2026-12-09')).toEqual({ estado: 'pronto', dias: 42 })
    expect(estadoRut('2026-12-09', '2026-12-09')).toEqual({ estado: 'pronto', dias: 0 })
    expect(estadoRut('2026-12-01', '2026-12-09')).toEqual({ estado: 'vencido', dias: -8 })
    expect(textoRut({ estado: 'vencido', dias: -8 })).toBe('RUT vencido hace 8 días')
    expect(textoRut({ estado: 'vencido', dias: -900 })).toBe('RUT vencido')
    expect(textoRut({ estado: 'pronto', dias: 1 })).toBe('El RUT vence mañana')
    expect(textoRut({ estado: 'pronto', dias: 0 })).toBe('El RUT vence hoy')
  })
  it('RENSPA con el formato de SENASA', () => {
    expect(renspaValido('13.012.0.00456/00')).toBe(true)
    expect(renspaValido(' 13.012.0.00456/00 ')).toBe(true)
    expect(renspaValido('1301200456')).toBe(false)
  })
  it('ubicación: centro del contorno o primer lugar marcado', () => {
    expect(ubicacionFinca(base)).toBeNull()
    expect(ubicacionFinca({ ...base, lug: [{ id: 'l', t: 'casa', n: '', p: [-33.1, -68.5] }] })).toEqual([-33.1, -68.5])
    expect(ubicacionFinca({ ...base, geo: [[-33, -68], [-33, -69], [-34, -69], [-34, -68]] })).toEqual([-33.5, -68.5])
  })
  it('el cuaderno de campo suma los datos de la finca al final', () => {
    const f: Finca = { ...base, ha: 12.5, dom: 'Ruta 7 km 1050', renspa: '13.012.0.00456/00', rut: '123', rutVto: '2027-03-31', catastro: '10-99', irr: '2045/88', casa: true, galpon: false }
    const t = cuaderno({ temp: '2026/27', fincas: [{ id: 'a', f }], curas: [], cosechas: [], riegos: [], entregas: [], prods: {} })
    expect(t[0].titulo).toBe('Aplicaciones fitosanitarias')
    const d = t[t.length - 1], fila = d.filas[0], col = (n: string) => fila[d.cols.indexOf(n)]
    expect(d.titulo).toBe('Datos de las fincas')
    expect(col('RENSPA')).toBe('13.012.0.00456/00'); expect(col('Vence el RUT')).toBe('31/03/2027'); expect(col('Casa')).toBe('Sí'); expect(col('Galpón')).toBe('No'); expect(col('Corriente eléctrica')).toBe('')
  })
})
