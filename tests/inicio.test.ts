import { describe, it, expect } from 'vitest'
import { avisosDeHoy, estadoFincas, nombreDe, resumenTemporada, ultimosMovimientos, type DatosInicio } from '../src/domain/inicio'

const hoy = '2026-12-07' // lunes
const prods = { a: { n: 'Spinosad', t: '', c: 7, e: 10, d: 1, u: 'L/ha', pr: null }, b: { n: 'Abamectina', t: '', c: 21, e: 28, d: 1, u: 'L/ha', pr: null } }
const finca = (id: string, n: string) => ({ id, f: { n, dest: 'mercado_interno' as const, cols: 3, rows: 3 } })
const base = (): DatosInicio => ({
  hoy, prods, cuadros: [{ id: 'c1', f: { finca_id: 'f2', i: 0, j: 0, ha: 1, esp: 'cereza', var: '', anio: 2020, dens: null, estado: 'produccion' as const, nota: '' } }],
  fincas: [finca('f1', 'Lote del río'), finca('f2', 'La Loma'), finca('f3', 'El Bajo')],
  curas: [
    { id: '01', f: { fecha: '2026-11-30', cu: ['f1'], items: [{ p: 'a', dosis: 1 }], nota: '' } },  // libre hoy (7 días)
    { id: '02', f: { fecha: '2026-12-01', cu: ['c1'], items: [{ p: 'a', dosis: 1 }], nota: '' } },  // cuadro de La Loma
    { id: '03', f: { fecha: '2026-12-05', cu: ['f3'], items: [{ p: 'b', dosis: 1 }], nota: '' } },  // faltan 19
  ],
  cosechas: [{ id: '10', f: { cu: 'f1', fecha: '2026-12-02', dest: 'mercado_interno' as const, n: 10, kgBin: 400, carencia: null } }, { id: '11', f: { cu: 'f1', fecha: '2026-03-01', dest: 'mercado_interno' as const, n: 99, kgBin: 400, carencia: null } }],
  riegos: [{ id: '20', f: { cu: 'f2', fecha: '2026-12-06', horas: 4, m3: 144.4, mm: 14.4 } }],
  tareas: [
    { id: '30', f: { t: 'Podar', cu: null, fecha: '2026-12-01', hecha: false } }, { id: '31', f: { t: 'Mallas', cu: 'f2', fecha: hoy, hecha: false } },
    { id: '32', f: { t: 'Hecha', cu: null, fecha: '2026-12-01', hecha: true } },
  ],
  turnos: [{ id: '40', f: { cu: 'f2', dias: [1, 4], hora: '06:00', horas: 4, resp: 'Pedro', activo: true } }, { id: '41', f: { cu: 'f3', dias: [2], hora: '06:00', horas: 4, resp: '', activo: true } }],
  entregas: [{ id: '50', f: { fecha: '2026-12-03', cu: 'f1', dest: 'mercado_interno' as const, comprador: 'Empaque', remito: '', bins: 4, kg: 1600, precio: 500, moneda: 'ARS' as const, estado: 'recibida' as const } }],
})

describe('inicio', () => {
  it('ordena los avisos por urgencia y arma cada uno', () => {
    const a = avisosDeHoy(base())
    expect(a[0]).toMatchObject({ k: 'warn', t: '1 tarea atrasada', ir: 'tareas' })
    expect(a[1]).toMatchObject({ k: 'ok', t: 'Lote del río ya se puede cosechar', fincaId: 'f1' })
    expect(a.map((x) => x.t)).toContain('Mallas')
    expect(a.map((x) => x.t)).toContain('Riego de 06:00 a 10:00 en La Loma')
    expect(a.some((x) => x.t.includes('El Bajo'))).toBe(false)          // ni turno de otro día ni carencia lejana
    expect(a.find((x) => x.ir === 'entregas')?.t).toBe('105 bines de Lote del río sin entregar')
  })
  it('avisa cuando una finca queda libre en pocos días', () => {
    const d = base(); d.hoy = '2026-12-06'
    expect(avisosDeHoy(d).map((x) => x.t)).toContain('Lote del río queda libre mañana')
  })
  it('sin nada pendiente no hay avisos', () => {
    const d = base(); d.tareas = []; d.turnos = []; d.cosechas = []; d.entregas = []; d.curas = []
    expect(avisosDeHoy(d)).toEqual([])
  })
  it('resume solo la temporada en curso', () => {
    const t = resumenTemporada(base())
    expect(t).toMatchObject({ temp: '2026/27', bines: 10, kg: 4000, curas: 3, m3: 144, aCobrar: { ARS: 800000 } })
  })
  it('últimos movimientos, del más nuevo al más viejo, con nombre de finca aunque la cura sea por cuadro', () => {
    const m = ultimosMovimientos(base(), 4)
    expect(m.map((x) => x.t)).toEqual(['Riego en La Loma', 'Cura en El Bajo', 'Entrega a Empaque', 'Cosecha en Lote del río'])
    expect(nombreDe(base(), 'c1')).toBe('La Loma'); expect(nombreDe(base(), 'x')).toBe('Finca borrada')
  })
  it('estado de fincas: primero las que esperan, la más próxima arriba', () => {
    expect(estadoFincas(base()).map((x) => x.f.f.n)).toEqual(['El Bajo', 'La Loma', 'Lote del río'])
  })
})
