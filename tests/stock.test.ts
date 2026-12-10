import { describe, it, expect } from 'vitest'
import { ajusteParaContar, alertas, calcularStock, clave, conLotes, consumoCura, loteSugerido, movDeForm, formMovVacio, saldoTras, unidadStock, type DatosStock } from '../src/domain/stock'
import { cuaderno } from '../src/domain/reportes'
import type { Cuadro, Curacion, Fertilizacion, Fertilizante, Finca, MovStock, Producto } from '../src/domain/types'

const finca: Finca = { n: 'La Chacra', dest: 'exportacion', cols: 2, rows: 1, ha: 10 }
const q = (id: string, ha: number) => ({ id, f: { finca_id: 'f1', i: 0, j: 0, ha, esp: 'durazno', var: '', anio: 2020, dens: null, estado: 'produccion', nota: '' } as Cuadro })
const spin: Producto = { n: 'Spinosad', t: 'Insecticida', c: 7, e: 10, d: 0.15, u: 'L/ha', pr: null, senasa: '33.456' }
const cobre: Producto = { n: 'Cobre', t: 'Fungicida', c: 7, e: 7, d: 200, u: 'g/hl', pr: null }
const urea: Fertilizante = { n: 'Urea', t: 'Granulado', N: 46, P: 0, K: 0, d: 150, u: 'kg/ha' }
const compra = (id: string, f: Partial<MovStock>) => ({ id, f: { fecha: '2026-11-01', tipo: 'compra', clase: 'producto', p: 'sp', cant: 10, ...f } as MovStock })
const cura = (id: string, f: Partial<Curacion>) => ({ id, f: { fecha: '2026-12-01', cu: ['f1'], items: [{ p: 'sp', dosis: 0.5 }], nota: '', ...f } as Curacion })
const base = (o: Partial<DatosStock>): DatosStock => ({ movs: [], curas: [], ferts: [], productos: { sp: spin, cb: cobre }, fertilizantes: { ur: urea }, fincas: [{ id: 'f1', f: finca }], cuadros: [q('a', 4), q('b', 6)], ...o })

describe('stock: consumo de cada cura', () => {
  it('dosis por ha × hectáreas tratadas; cc/hl y g/hl con el caldo', () => {
    expect(consumoCura(cura('c', {}).f, { sp: spin }, [{ id: 'f1', f: finca }], [q('a', 4), q('b', 6)])).toEqual([5])
    expect(consumoCura(cura('c', { cuadros: { f1: ['a'] } }).f, { sp: spin }, [{ id: 'f1', f: finca }], [q('a', 4), q('b', 6)])).toEqual([2])
    // 200 g/hl con 1500 L/ha de caldo = 3 kg/ha; × 4 ha = 12 kg
    expect(consumoCura(cura('c', { cuadros: { f1: ['a'] }, caldo: 1500, items: [{ p: 'cb', dosis: 200 }] }).f, { cb: cobre }, [{ id: 'f1', f: finca }], [q('a', 4)])).toEqual([12])
    expect(consumoCura(cura('c', { items: [{ p: 'cb', dosis: 200 }] }).f, { cb: cobre }, [{ id: 'f1', f: finca }], [])).toEqual([null])
  })
  it('unidad del stock según la dosis', () => {
    expect(unidadStock('L/ha')).toBe('L'); expect(unidadStock('cc/hl')).toBe('L'); expect(unidadStock('kg/ha')).toBe('kg'); expect(unidadStock('g/hl')).toBe('kg')
  })
})

describe('stock: saldo y lotes', () => {
  it('se descuenta solo con las curas y fertilizaciones; los insumos sin compras no aparecen', () => {
    const st = calcularStock(base({ movs: [compra('m1', { cant: 20, lote: 'A1', vto: '2027-05-01' }), compra('m2', { clase: 'fertilizante', p: 'ur', cant: 1000 })],
      curas: [cura('c1', {}), cura('c2', { items: [{ p: 'cb', dosis: 1 }] })],
      ferts: [{ id: 'x1', f: { fecha: '2026-12-02', cu: ['f1'], items: [{ p: 'ur', dosis: 150 }], met: 'suelo', nota: '' } as Fertilizacion }] }))
    expect(st.get(clave('producto', 'sp'))).toMatchObject({ entrado: 20, usado: 5, saldo: 15, u: 'L' })
    expect(st.get(clave('fertilizante', 'ur'))).toMatchObject({ entrado: 1000, usado: 1500, saldo: -500, u: 'kg' })
    expect(st.has(clave('producto', 'cb'))).toBe(false)
  })
  it('si se anula o corrige la cura, el stock vuelve solo', () => {
    const movs = [compra('m1', { cant: 20 })]
    expect(calcularStock(base({ movs, curas: [] })).get('producto:sp')!.saldo).toBe(20)
    expect(calcularStock(base({ movs, curas: [cura('c1', { items: [{ p: 'sp', dosis: 1 }] })] })).get('producto:sp')!.saldo).toBe(10)
  })
  it('la salida va al lote guardado en la cura; las viejas sin lote, al que vence primero', () => {
    const movs = [compra('m1', { cant: 10, lote: 'VIEJO', vto: '2027-01-01' }), compra('m2', { cant: 10, lote: 'NUEVO', vto: '2028-01-01' })]
    const st = calcularStock(base({ movs, curas: [cura('c1', { items: [{ p: 'sp', dosis: 0.3 }] }), cura('c2', { items: [{ p: 'sp', dosis: 0.2, lote: { m: 'm2', l: 'NUEVO' } }] })] }))
    const s = st.get('producto:sp')!
    expect(s.lotes.map((l) => [l.l, l.saldo])).toEqual([['VIEJO', 7], ['NUEVO', 8]])
    expect(s.saldo).toBe(15)
  })
  it('ajuste al contar lo que hay', () => {
    const s = calcularStock(base({ movs: [compra('m1', { cant: 20 })], curas: [cura('c1', {})] })).get('producto:sp')!
    expect(ajusteParaContar(s, 14)).toBe(-1)
    const s2 = calcularStock(base({ movs: [compra('m1', { cant: 20 }), { id: 'm9', f: { fecha: '2026-12-05', tipo: 'ajuste', clase: 'producto', p: 'sp', cant: -1, m: 'm1' } }], curas: [cura('c1', {})] })).get('producto:sp')!
    expect(s2.saldo).toBe(14); expect(s2.lotes[0].saldo).toBe(14)
  })
  it('lo que no se puede calcular se cuenta aparte', () => {
    const s = calcularStock(base({ movs: [compra('m1', { p: 'cb', cant: 5 })], curas: [cura('c1', { items: [{ p: 'cb', dosis: 200 }] })] })).get('producto:cb')!
    expect(s.sinCalcular).toBe(1); expect(s.saldo).toBe(5)
  })
})

describe('stock: lote que toma la cura sin tipearlo', () => {
  const movs = [compra('m1', { cant: 1, lote: 'VENCIDO', vto: '2026-11-15' }), compra('m2', { cant: 10, lote: 'B2', vto: '2027-09-01' }), compra('m3', { cant: 10, lote: 'C3', vto: '2027-03-01' })]
  const st = calcularStock(base({ movs }))
  it('propone el que vence primero sin estar vencido', () => {
    expect(loteSugerido(st.get('producto:sp'), '2026-12-10')).toEqual({ m: 'm3', l: 'C3', vto: '2027-03-01' })
    expect(loteSugerido(st.get('producto:cb'), '2026-12-10')).toBeUndefined()
  })
  it('no propone un lote comprado después de la fecha de la cura', () => {
    expect(loteSugerido(calcularStock(base({ movs: [compra('m1', { fecha: '2026-12-20', lote: 'X' })] })).get('producto:sp'), '2026-12-10')).toBeUndefined()
  })
  it('a los ítems nuevos les pone el lote; los guardados conservan el suyo o ninguno', () => {
    const items = [{ p: 'sp', car: { n: 'Spinosad', c: 7, e: 10 } }, { p: 'sp' }, { p: 'sp', lote: { m: 'm2', l: 'B2' } }]
    const r = conLotes(items, 'producto', st, '2026-12-10', (it) => !('car' in it))
    expect(r.map((x) => x.lote?.l)).toEqual([undefined, 'C3', 'B2'])
  })
  it('avisa si el saldo queda negativo con la cura (al corregir no descuenta dos veces)', () => {
    const s = calcularStock(base({ movs: [compra('m1', { cant: 4 })], curas: [cura('c1', { items: [{ p: 'sp', dosis: 0.3 }] })] }))
    expect(saldoTras(s, 'producto', [{ p: 'sp' }], [5])).toEqual([{ p: 'sp', saldo: -4, u: 'L' }])
    expect(saldoTras(s, 'producto', [{ p: 'sp' }], [5], [{ p: 'sp' }], [3])).toEqual([{ p: 'sp', saldo: -1, u: 'L' }])
    expect(saldoTras(s, 'producto', [{ p: 'cb' }], [5])).toEqual([])
  })
  it('alertas: negativo, vencido con saldo y por vencer', () => {
    const a = alertas(calcularStock(base({ movs: [...movs], curas: [cura('c1', { items: [{ p: 'sp', dosis: 3 }] })] })), '2026-12-10')
    expect(a.map((x) => [x.tipo, x.l ?? ''])).toEqual([['negativo', '']])
    const b = alertas(st, '2026-12-10')
    expect(b.map((x) => [x.tipo, x.l])).toEqual([['vencido', 'VENCIDO']])
    expect(alertas(st, '2027-01-15').map((x) => [x.tipo, x.l])).toEqual([['vencido', 'VENCIDO'], ['por_vencer', 'C3']])
  })
})

describe('stock: formulario de compra y ajuste', () => {
  const hoy = '2026-12-10'
  it('valida', () => {
    expect(movDeForm({ ...formMovVacio(hoy), cant: '5' }, hoy)).toEqual({ error: 'Elegí el agroquímico.' })
    expect(movDeForm({ ...formMovVacio(hoy), p: 'sp', cant: '0' }, hoy)).toHaveProperty('error')
    expect(movDeForm({ ...formMovVacio('2026-12-11'), p: 'sp', cant: '1' }, hoy)).toHaveProperty('error')
    expect(movDeForm({ ...formMovVacio(hoy), tipo: 'ajuste', p: 'sp', cant: '-2,5' }, hoy)).toEqual({ ok: { fecha: hoy, tipo: 'ajuste', clase: 'producto', p: 'sp', cant: -2.5 } })
  })
  it('guarda solo lo cargado; al corregir vacía lo borrado', () => {
    expect(movDeForm({ ...formMovVacio(hoy), p: 'sp', cant: '20', lote: ' A 123 ', vto: '2028-01-01', doc: 'Rto 0001-0045' }, hoy))
      .toEqual({ ok: { fecha: hoy, tipo: 'compra', clase: 'producto', p: 'sp', cant: 20, lote: 'A 123', vto: '2028-01-01', doc: 'Rto 0001-0045' } })
    const r = movDeForm({ ...formMovVacio(hoy), p: 'sp', cant: '20' }, hoy, true) as { ok: MovStock }
    expect(r.ok).toMatchObject({ lote: '', vto: '', prov: '', doc: '' })
  })
})

describe('cuaderno de campo: n° SENASA y lote del envase', () => {
  it('salen en la planilla de aplicaciones', () => {
    const t = cuaderno({ temp: '2026/27', fincas: [{ id: 'f1', f: finca }], cuadros: [q('a', 4)], curas: [cura('c1', { items: [{ p: 'sp', dosis: 0.15, lote: { m: 'm1', l: 'A123', vto: '2028-03-01' } }] })], cosechas: [], riegos: [], entregas: [], prods: { sp: spin } })
    const tab = t.find((x) => x.titulo === 'Aplicaciones fitosanitarias')!
    const fila = tab.filas[0], col = (n: string) => fila[tab.cols.indexOf(n)]
    expect(col('N° SENASA')).toBe('33.456'); expect(col('Lote')).toBe('A123'); expect(col('Vencimiento del lote')).toBe('01/03/2028')
  })
})
