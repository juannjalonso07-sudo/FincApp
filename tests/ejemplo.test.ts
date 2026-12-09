import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { fincaDeEjemplo, NOMBRE_FINCA_EJEMPLO } from '../src/domain/ejemplos'
import { avisosDeHoy, estadoFincas, resumenTemporada, type DatosInicio } from '../src/domain/inicio'
import { derivedId, uuidv7 } from '../src/lib/ids'
import { Store } from '../src/db/store'
import { PASOS_RECORRIDO, marcarRecorridoVisto, recorridoVisto } from '../src/app/pasosRecorrido'

const hoy = '2026-12-09'
let n = 0
const seq = () => `00000000-0000-7000-8000-${String(++n).padStart(12, '0')}`
const rows = (items: ReturnType<typeof fincaDeEjemplo>, entity: string) => items.filter((i) => i.entity === entity).map((i) => ({ id: i.id, f: i.fields as any }))

describe('finca de ejemplo', () => {
  const items = fincaDeEjemplo(hoy, seq)
  const d: DatosInicio = {
    hoy, fincas: rows(items, 'finca'), cuadros: rows(items, 'cuadro').filter((c) => !c.f.tipo), curas: rows(items, 'curacion'), cosechas: rows(items, 'cosecha'), riegos: rows(items, 'riego'),
    tareas: rows(items, 'tarea'), turnos: rows(items, 'turno'), entregas: rows(items, 'entrega'), prods: Object.fromEntries(rows(items, 'producto').map((p) => [p.id, p.f])),
  }

  it('es una sola finca, con ids únicos y todo apuntando a ella', () => {
    expect(d.fincas).toHaveLength(1)
    expect(d.fincas[0].f.n).toBe(NOMBRE_FINCA_EJEMPLO)
    const fid = d.fincas[0].id
    expect(new Set(items.map((i) => `${i.entity}:${i.id}`)).size).toBe(items.length)
    expect(d.cuadros.every((c) => c.f.finca_id === fid)).toBe(true)
    expect([...d.curas.flatMap((c) => c.f.cu), ...d.cosechas.map((c) => c.f.cu), ...d.riegos.map((r) => r.f.cu)].every((x) => x === fid)).toBe(true)
    expect(rows(items, 'cuadro').filter((c) => c.f.tipo).map((c) => c.f.tipo)).toEqual(['pasillo', 'pileta', 'bomba', 'entrada'])
    expect(items.find((i) => i.entity === 'riegocfg')?.id).toBe(derivedId(fid, 'riegocfg'))
  })

  it('muestra una carencia en curso solo en algunos cuadros, y avisos para hoy', () => {
    const [e] = estadoFincas(d)
    expect(e.e.libre).toBe(false)
    expect(e.e.faltan).toBe(17)                     // Tebuconazol hace 4 días, 21 para exportación
    expect(e.parcial).toMatch(/3/)                  // solo los duraznos
    expect(avisosDeHoy(d).length).toBeGreaterThan(0)
    const t = resumenTemporada(d)
    expect(t.kg).toBe(12 * 400 + 8 * 380)
    expect(t.curas).toBe(3)
  })

  it('las curas guardan su copia de la carencia, como las reales', () => {
    for (const c of d.curas) for (const it of c.f.items) expect(d.prods[it.p]?.n).toBe(it.car?.n)
  })

  it('se guarda en una base aparte: la de la empresa queda intacta', async () => {
    const real = await Store.open('fincapp:u:o'), ej = await Store.open('fincapp:u:o:ejemplo')
    await real.patch('finca', uuidv7(), { n: 'Mi finca', dest: 'exportacion', cols: 1, rows: 1 })
    await ej.patchMany(fincaDeEjemplo(hoy, uuidv7))
    expect((await real.list('finca')).map((f) => f.fields.n)).toEqual(['Mi finca'])
    expect(await real.pendingCount()).toBe(1)
    expect((await ej.list('finca')).map((f) => f.fields.n)).toEqual([NOMBRE_FINCA_EJEMPLO])
    real.close(); ej.close()
  })
})

describe('recorrido de bienvenida', () => {
  it('tiene 5 pasos: finca, mapa, cura, carencia y Piche', () => {
    expect(PASOS_RECORRIDO.map((p) => p.page)).toEqual(['fincas', 'mapa', 'curacion', 'inicio', 'inicio'])
    expect(PASOS_RECORRIDO.at(-1)!.foco).toBe('.piche-fab')
  })
  it('se recuerda por usuario', () => {
    const mem: Record<string, string> = {}
    ;(globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v } }
    expect(recorridoVisto('a')).toBe(false)
    marcarRecorridoVisto('a')
    expect(recorridoVisto('a')).toBe(true)
    expect(recorridoVisto('b')).toBe(false)
  })
})
