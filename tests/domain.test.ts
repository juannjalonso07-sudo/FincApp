import { describe, it, expect } from 'vitest'
import { addDays, diffDays, temporada, isISO } from '../src/domain/dates'
import { diasCarencia, libreDe, estadoFinca, chequeoCosecha, validarProducto, curaAlcanza, cuadrosEnCarencia, nroCuadro, itemsDeCura, curasConSimulada } from '../src/domain/carencia'
import { calcRiego } from '../src/domain/riego'
import { tendencia, agrupar, validarPrecio } from '../src/domain/mercado'
import { fruitSvg } from '../src/domain/fruit'
import { ESP, VARS, PIES, CONDUCCION, PIE_PROPIO, condDe, piesDe, plantasHa } from '../src/domain/catalog'

const prods = { a: { n: 'Spinosad', t: '', c: 7, e: 10, d: 1, u: 'L/ha', pr: null }, b: { n: 'Abamectina', t: '', c: 21, e: 28, d: 1, u: 'L/ha', pr: null } }
const cura = (id: string, fecha: string, cu: string[], p: string) => ({ id, f: { fecha, cu, items: [{ p, dosis: 1 }], nota: '' } })

describe('fechas', () => {
  it('suma y resta días sin errores de huso ni de fin de mes', () => {
    expect(addDays('2026-02-27', 3)).toBe('2026-03-02'); expect(addDays('2026-12-30', 3)).toBe('2027-01-02'); expect(diffDays('2026-11-19', '2026-11-23')).toBe(4)
  })
  it('temporada de julio a junio', () => { expect(temporada('2026-11-19')).toBe('2026/27'); expect(temporada('2027-03-01')).toBe('2026/27') })
  it('valida fechas', () => { expect(isISO('2026-02-30')).toBe(true) /* JS normaliza */; expect(isISO('hoy')).toBe(false) })
})
describe('carencia', () => {
  it('exportación usa el mayor valor', () => { expect(diasCarencia(prods.a, 'exportacion')).toBe(10); expect(diasCarencia(prods.a, 'mercado_interno')).toBe(7) })
  it('queda libre cuando termina la carencia MÁS larga', () => {
    const curas = [cura('1', '2026-11-10', ['f1'], 'a'), cura('2', '2026-11-12', ['f1'], 'b'), cura('3', '2026-11-12', ['f2'], 'a')]
    const L = libreDe('f1', 'mercado_interno', curas, prods)!; expect(L.fecha).toBe('2026-12-03'); expect(L.producto).toBe('Abamectina')
    expect(libreDe('f9', 'mercado_interno', curas, prods)).toBeNull()
  })
  it('estado: faltan días y progreso; listo cuando vence', () => {
    const L = libreDe('f1', 'mercado_interno', [cura('1', '2026-11-10', ['f1'], 'b')], prods)!   // libre 2026-12-01
    const e = estadoFinca(L, '2026-11-19'); expect(e.libre).toBe(false); expect(e.faltan).toBe(12); expect(e.progreso).toBe(43)
    expect(estadoFinca(L, '2026-12-01').libre).toBe(true); expect(estadoFinca(null, '2026-11-19').libre).toBe(true)
  })
  it('una cura posterior a la cosecha no la bloquea (cosecha con fecha pasada)', () => {
    const curas = [cura('1', '2026-11-10', ['f1'], 'a'), cura('2', '2026-11-20', ['f1'], 'b')]
    expect(chequeoCosecha('f1', 'mercado_interno', '2026-11-18', curas, prods).dentro).toBe(false)   // libre el 17; la cura del 20 es posterior y no cuenta
  })
  it('cosechar dentro de carencia se detecta', () => {
    expect(chequeoCosecha('f1', 'mercado_interno', '2026-11-12', [cura('1', '2026-11-10', ['f1'], 'a')], prods).dentro).toBe(true)
    expect(chequeoCosecha('f1', 'mercado_interno', '2026-11-17', [cura('1', '2026-11-10', ['f1'], 'a')], prods).dentro).toBe(false)
  })
  it('valida productos: la carencia debe venir de la etiqueta', () => {
    expect(validarProducto({ n: 'X', c: 1, e: 1, d: 1 })).toMatch(/nombre/); expect(validarProducto({ n: 'Ok', c: -1, e: 1, d: 1 })).toMatch(/interno/)
    expect(validarProducto({ n: 'Ok', c: 7, e: 400, d: 1 })).toMatch(/exportación/); expect(validarProducto({ n: 'Ok', c: 7, e: 7, d: 0 })).toMatch(/dosis/); expect(validarProducto({ n: 'Ok', c: 7, e: 7, d: 1 })).toBeNull()
  })
})
describe('riego y mercado', () => {
  it('m³ y mm', () => { expect(calcRiego(4, 10, 2)).toEqual({ m3: 144, mm: 7.2 }); expect(calcRiego(1, 1, 0).mm).toBe(0) })
  it('tendencias', () => {
    const P = (p: number, fecha: string) => ({ f: { esp: 'durazno', zona: 'Z', dest: 'mercado_interno' as const, moneda: 'ARS' as const, p, fecha, temp: '2026/27' } })
    expect(tendencia([P(100, '2026-11-01'), P(110, '2026-11-10')]).dir).toBe('sube'); expect(tendencia([P(100, '2026-11-01'), P(90, '2026-11-10')]).dir).toBe('baja')
    expect(tendencia([P(100, '2026-11-01'), P(100.3, '2026-11-10')]).dir).toBe('estable'); expect(tendencia([P(100, '2026-11-01')]).dir).toBe('nuevo')
    expect(agrupar([P(1, '2026-11-01'), P(2, '2026-11-02')]).length).toBe(1)
  })
  it('valida precios', () => { expect(validarPrecio({ p: '0', zona: 'x' })).toMatch(/mayor/); expect(validarPrecio({ p: '12,5', zona: '' })).toMatch(/zona/); expect(validarPrecio({ p: '12,5', zona: 'x' })).toBeNull() })
})
describe('catálogo', () => {
  it('cada cultivo con variedades existe y tiene ícono', () => { for (const k of Object.keys(VARS)) { expect(ESP[k]).toBeTruthy(); expect(fruitSvg(k)).toContain('<svg') } expect(Object.keys(ESP).length).toBeGreaterThanOrEqual(23) })
  it('pies y conducción: solo cultivos que existen, sin repetidos, y siempre hay opciones', () => {
    for (const k of [...Object.keys(PIES), ...Object.keys(CONDUCCION)]) expect(ESP[k]).toBeTruthy()
    for (const k of Object.keys(ESP)) { const p = piesDe(k), c = condDe(k); expect(p).toContain(PIE_PROPIO); expect(new Set(p).size).toBe(p.length); expect(c.length).toBeGreaterThan(0); expect(new Set(c).size).toBe(c.length) }
    for (const k of Object.keys(VARS)) expect(new Set(VARS[k]).size).toBe(VARS[k].length)
    expect(condDe('vid')).toContain('Parral cuyano'); expect(piesDe('vid')).toContain('1103 Paulsen'); expect(piesDe('durazno')).toContain('GF 677')
  })
  it('plantas por hectárea según el marco de plantación', () => {
    expect(plantasHa(4, 2)).toBe(1250); expect(plantasHa(2.5, 1)).toBe(4000); expect(plantasHa(3.5, 1.2)).toBe(2381)
    expect(plantasHa(null, 2)).toBeNull(); expect(plantasHa(4, 0)).toBeNull(); expect(plantasHa(undefined, undefined)).toBeNull()
  })
})

describe('carencia guardada en la cura', () => {
  it('si se borra o se edita el producto, la cura conserva su carencia original', () => {
    const curas = [{ id: 'a', f: { fecha: '2026-11-01', cu: ['f1'], items: [{ p: 'gone', dosis: 1, car: { n: 'X', c: 20, e: 30 } }], nota: '' } }]
    expect(libreDe('f1', 'exportacion', curas, {})?.fecha).toBe('2026-12-01')
    expect(libreDe('f1', 'exportacion', curas, { gone: { n: 'X', c: 1, e: 1, t: '', d: 1, u: '', pr: 0 } as any })?.fecha).toBe('2026-12-01')
  })
})

describe('corregir una cura', () => {
  it('la carencia se recalcula con los datos corregidos y la versión vieja no cuenta', () => {
    const curas = [cura('1', '2026-11-10', ['f1'], 'b'), cura('2', '2026-11-01', ['f1'], 'a')]
    expect(libreDe('f1', 'mercado_interno', curas, prods)?.fecha).toBe('2026-12-01')   // Abamectina 21 d
    // se cargó Abamectina por error: era Spinosad
    const corregida = { ...curas[0].f, items: itemsDeCura([{ p: 'a', dosis: '1,5', plaga: ' trips ' }], prods) }
    expect(corregida.items).toEqual([{ p: 'a', dosis: 1.5, plaga: 'trips', car: { n: 'Spinosad', c: 7, e: 10 } }])
    const sim = curasConSimulada(curas, corregida, '1')
    expect(sim).toHaveLength(2)
    expect(libreDe('f1', 'mercado_interno', sim, prods)?.fecha).toBe('2026-11-17')
    expect(libreDe('f1', 'mercado_interno', curasConSimulada(curas, { ...corregida, cu: ['f2'] }, '1'), prods)?.fecha).toBe('2026-11-08')
  })
  it('un ítem que ya estaba conserva la carencia de la etiqueta al aplicar; uno nuevo toma la actual', () => {
    const viejo = { n: 'Spinosad', c: 3, e: 3 }
    expect(itemsDeCura([{ p: 'a', dosis: '1', plaga: '', car: viejo }, { p: 'b', dosis: '2', plaga: '' }], prods)).toEqual([
      { p: 'a', dosis: 1, car: viejo }, { p: 'b', dosis: 2, car: { n: 'Abamectina', c: 21, e: 28 } }])
    expect(itemsDeCura([{ p: 'gone', dosis: '1', plaga: '' }], prods)).toEqual([{ p: 'gone', dosis: 1 }])
  })
  it('una cura nueva se suma sin sacar ninguna', () => {
    const curas = [cura('1', '2026-11-10', ['f1'], 'b')]
    expect(curasConSimulada(curas, curas[0].f, null)).toHaveLength(2)
  })
})

import { areaHa, capaSatelital, distanciaM, simplificar } from '../src/domain/geo'
import { validarTurno, turnosDelDia, choques, stockBines, validarEntrega, resumenEntregas, resumenCuadrillas } from '../src/domain/operaciones'
describe('mapa', () => {
  it('un cuadrado de ~100 m de lado mide ~1 ha', () => {
    const d = 100 / 111_320, la = -33, lo = -68.8, dl = d / Math.cos(la * Math.PI / 180)
    expect(areaHa([[la, lo], [la, lo + dl], [la + d, lo + dl], [la + d, lo]])).toBeCloseTo(1, 1)
    expect(areaHa([[0, 0], [1, 1]])).toBe(0)
  })
})
describe('turnos de riego', () => {
  const T = (id: string, cu: string, dias: number[], hora: string, horas: number) => ({ id, f: { cu, dias, hora, horas, resp: '', activo: true } })
  it('valida y ordena los turnos del día', () => {
    expect(validarTurno({ cu: 'a', dias: [], hora: '06:00', horas: 2 })).toMatch(/día/)
    expect(validarTurno({ cu: 'a', dias: [1], hora: '25:00', horas: 2 })).toMatch(/hora/)
    const ts = [T('1', 'a', [5], '18:00', 2), T('2', 'b', [5], '06:30', 4), T('3', 'c', [1], '06:00', 1)]
    expect(turnosDelDia(ts, '2026-11-20').map((t) => t.id)).toEqual(['2', '1'])   // 20/11/2026 es viernes
  })
  it('avisa si dos turnos de la misma finca se pisan', () => {
    const ts = [T('1', 'a', [1, 3], '06:00', 4)]
    expect(choques(ts, { cu: 'a', dias: [3], hora: '09:00', horas: 2, resp: '', activo: true }).length).toBe(1)
    expect(choques(ts, { cu: 'a', dias: [3], hora: '10:00', horas: 2, resp: '', activo: true }).length).toBe(0)
    expect(choques(ts, { cu: 'b', dias: [3], hora: '09:00', horas: 2, resp: '', activo: true }).length).toBe(0)
  })
})
describe('cuadrillas y entregas', () => {
  const cos = [{ id: 'c1', f: { cu: 'a', fecha: '2026-12-02', dest: 'exportacion' as const, n: 10, kgBin: 400, carencia: null, cuadrilla: 'q1' } }, { id: 'c2', f: { cu: 'a', fecha: '2026-12-03', dest: 'exportacion' as const, n: 6, kgBin: 400, carencia: null, cuadrilla: 'q1' } }]
  const ent = [{ id: 'e1', f: { fecha: '2026-12-04', cu: 'a', dest: 'exportacion' as const, comprador: 'Empaque Sur', remito: '0001', bins: 12, kg: 4700, precio: 500, moneda: 'ARS' as const, estado: 'recibida' as const } }]
  it('stock de bines = cosechados − entregados', () => { expect(stockBines(cos, ent)).toEqual({ a: 4 }) })
  it('resumen de cuadrilla: bines, días y pago por bin', () => {
    expect(resumenCuadrillas(cos, [{ id: 'q1', f: { n: 'Los Pérez', jefe: 'Juan', personas: 8, tarifa: 1500, activa: true } }], '2026/27')[0]).toMatchObject({ bins: 16, dias: 2, pago: 24000 })
  })
  it('entregas: validación y lo pendiente de liquidar', () => {
    expect(validarEntrega({ cu: 'a', comprador: 'XY', bins: 0, kg: 1 })).toMatch(/bines/)
    expect(resumenEntregas(ent, '2026/27')).toMatchObject({ kg: 4700, bins: 12, monto: { ARS: 2_350_000 }, pendiente: { ARS: 2_350_000 } })
  })
})

import { cuaderno, csv } from '../src/domain/reportes'
describe('reportes', () => {
  it('cuaderno de campo de la temporada, con la carencia guardada en la cura', () => {
    const t = cuaderno({ temp: '2026/27', fincas: [{ id: 'a', f: { n: 'Lote 1', dest: 'exportacion', cols: 1, rows: 1 } }],
      curas: [{ id: 'c', f: { fecha: '2026-11-01', cu: ['a'], items: [{ p: 'x', dosis: 0.5, car: { n: 'Captan', c: 7, e: 14 } }], nota: '' } }, { id: 'old', f: { fecha: '2026-05-01', cu: ['a'], items: [], nota: '' } }],
      cosechas: [], riegos: [], entregas: [], prods: {} })
    expect(t[0].filas).toEqual([['01/11/2026', '', 'Lote 1', 'Toda la finca', '', 'Captan', '', '', '', '', '', '0.5', '', '', '', '', '', '', '', 14, '15/11/2026', '']])
  })
  it('el cuaderno dice en qué cuadros se curó y de cuáles se cosechó', () => {
    const cuadros = [0, 1, 2, 3].map((k) => ({ id: `q${k}`, f: { finca_id: 'a', i: k % 2, j: Math.floor(k / 2), ha: 1, esp: 'pera', var: '', anio: 2020, dens: null, estado: 'produccion' as const, nota: '' } }))
    const t = cuaderno({ temp: '2026/27', fincas: [{ id: 'a', f: { n: 'Lote 1', dest: 'mercado_interno', cols: 2, rows: 2 } }], cuadros,
      curas: [{ id: 'c', f: { fecha: '2026-11-01', cu: ['a'], items: [{ p: 'x', dosis: 1, car: { n: 'Captan', c: 7, e: 14 } }], nota: '', cuadros: { a: ['q3', 'q0'] } } }],
      cosechas: [{ id: 'k', f: { cu: 'a', fecha: '2026-11-20', dest: 'mercado_interno', n: 2, kgBin: 400, carencia: null, cuadros: ['q1'] } }], riegos: [], entregas: [], prods: {} })
    expect(t[0].filas[0][t[0].cols.indexOf('Cuadros')]).toBe('1, 4'); expect(t.find((x) => x.titulo === 'Cosechas')!.filas[0][2]).toBe('2')
  })
  it('CSV para Excel en español y sin fórmulas inyectadas', () => {
    const s = csv({ titulo: 'x', cols: ['A', 'B'], filas: [['=HYPERLINK("x")', 1.5], ['a;b', 2]] })
    expect(s.startsWith('﻿')).toBe(true); expect(s).toContain(`"'=HYPERLINK(""x"")";1,5`); expect(s).toContain('"a;b";2')
  })
})

describe('curas por cuadro', () => {
  // f1 tiene los cuadros q1, q2, q3. Spinosad (7 d) en q1 el 10/11; Abamectina (21 d) solo en q2 el 12/11.
  const curas = [
    { id: '1', f: { fecha: '2026-11-10', cu: ['f1'], items: [{ p: 'a', dosis: 1 }], nota: '', cuadros: { f1: ['q1'] } } },
    { id: '2', f: { fecha: '2026-11-12', cu: ['f1'], items: [{ p: 'b', dosis: 1 }], nota: '', cuadros: { f1: ['q2'] } } },
  ]
  it('una cura vieja (sin cuadros) o con lista vacía alcanza a toda la finca', () => {
    expect(curaAlcanza({ fecha: '2026-11-10', cu: ['f1'], items: [], nota: '' }, 'f1', ['q3'])).toBe(true)
    expect(curaAlcanza({ fecha: '2026-11-10', cu: ['f1'], items: [], nota: '', cuadros: { f1: [] } }, 'f1', ['q3'])).toBe(true)
    expect(curaAlcanza({ fecha: '2026-11-10', cu: ['f1'], items: [], nota: '', cuadros: { f1: ['q1'] } }, 'f2')).toBe(false)
  })
  it('cada cuadro queda libre según lo que se le aplicó a él', () => {
    expect(libreDe('f1', 'mercado_interno', curas, prods, undefined, ['q1'])?.fecha).toBe('2026-11-17')
    expect(libreDe('f1', 'mercado_interno', curas, prods, undefined, ['q2'])?.fecha).toBe('2026-12-03')
    expect(libreDe('f1', 'mercado_interno', curas, prods, undefined, ['q3'])).toBeNull()
  })
  it('la finca en general sigue siendo prudente: toma la carencia más larga de cualquier cuadro', () => {
    expect(libreDe('f1', 'mercado_interno', curas, prods)?.fecha).toBe('2026-12-03')
  })
  it('se puede cosechar un cuadro libre aunque otro de la misma finca esté en carencia', () => {
    expect(chequeoCosecha('f1', 'mercado_interno', '2026-11-20', curas, prods, ['q1', 'q3']).dentro).toBe(false)
    expect(chequeoCosecha('f1', 'mercado_interno', '2026-11-20', curas, prods, ['q1', 'q2']).dentro).toBe(true)
    expect(chequeoCosecha('f1', 'mercado_interno', '2026-11-20', curas, prods).dentro).toBe(true)
  })
  it('cuenta los cuadros en carencia y numera por filas', () => {
    expect(cuadrosEnCarencia('f1', 'mercado_interno', ['q1', 'q2', 'q3'], curas, prods, '2026-11-20')).toEqual(['q2'])
    expect(nroCuadro({ i: 0, j: 0 }, 4)).toBe(1); expect(nroCuadro({ i: 2, j: 1 }, 4)).toBe(7)
  })
})

import { lugaresLibres, reacomodar, mover, validarAlta, etiquetaCuadro, filasNecesarias } from '../src/domain/cuadros'
import { nombresCuadros } from '../src/app/ui'
describe('grilla de cuadros a medida', () => {
  const q = (id: string, i: number, j: number, nom?: string) => ({ id, f: { i, j, nom } })
  it('los cuadros nuevos llenan primero los huecos y después agregan filas', () => {
    expect(lugaresLibres([{ i: 0, j: 0 }, { i: 2, j: 0 }], 3, 4)).toEqual([{ i: 1, j: 0 }, { i: 0, j: 1 }, { i: 1, j: 1 }, { i: 2, j: 1 }])
    expect(filasNecesarias(lugaresLibres([], 3, 15))).toBe(5)
  })
  it('reacomodar mantiene el orden y cierra huecos', () => {
    expect(reacomodar([q('b', 2, 0), q('a', 0, 0), q('c', 1, 2)], 2)).toEqual([{ id: 'a', i: 0, j: 0 }, { id: 'b', i: 1, j: 0 }, { id: 'c', i: 0, j: 1 }])
  })
  it('mover intercambia con el vecino, va a un hueco o no sale de la grilla', () => {
    const qs = [q('a', 0, 0), q('b', 1, 0)]
    expect(mover(qs, 'a', 1, 0, 3)).toEqual([{ id: 'a', i: 1, j: 0 }, { id: 'b', i: 0, j: 0 }])
    expect(mover(qs, 'b', 1, 0, 3)).toEqual([{ id: 'b', i: 2, j: 0 }])
    expect(mover(qs, 'a', -1, 0, 3)).toEqual([]); expect(mover(qs, 'b', 0, 1, 3)).toEqual([{ id: 'b', i: 1, j: 1 }])
  })
  it('valida el alta de varios cuadros', () => {
    expect(validarAlta(15, 1.5, 9)).toBeNull(); expect(validarAlta(0, 1, 0)).toMatch(/cuántos/); expect(validarAlta(10, 1, 295)).toMatch(/hasta 300/); expect(validarAlta(1, 0, 0)).toMatch(/hectáreas/)
  })
  it('usa el nombre del cuadro si tiene, si no el número', () => {
    expect(etiquetaCuadro({ i: 1, j: 1, nom: ' Lote del fondo ' }, 3)).toBe('Lote del fondo'); expect(etiquetaCuadro({ i: 1, j: 1 }, 3)).toBe('Cuadro 5')
    const base = { finca_id: 'f', ha: 1, esp: 'pera', var: '', anio: 2020, dens: null, estado: 'joven' as const, nota: '' }
    const cs = [{ id: 'x', f: { ...base, i: 0, j: 0 } }, { id: 'y', f: { ...base, i: 1, j: 0, nom: 'Fondo' } }, { id: 'z', f: { ...base, i: 2, j: 0 } }]
    expect(nombresCuadros(['z', 'x'], cs, 3)).toBe('cuadros 1 y 3'); expect(nombresCuadros(['y', 'x'], cs, 3)).toBe('Cuadro 1 y Fondo')
  })
})

describe('mapa', () => {
  it('simplifica un trazo a mano sin alejarse del dedo', () => {
    // Cuadrado de ~100 m trazado con muchos puntos por lado: quedan las 4 esquinas (+ el cierre).
    const d = 0.0009, lado = (a: [number, number], b: [number, number]) => Array.from({ length: 50 }, (_, i) => [a[0] + (b[0] - a[0]) * i / 50, a[1] + (b[1] - a[1]) * i / 50] as [number, number])
    const c: [number, number][] = [[-33, -68.8], [-33, -68.8 + d], [-33 + d, -68.8 + d], [-33 + d, -68.8]]
    const pts = [...lado(c[0], c[1]), ...lado(c[1], c[2]), ...lado(c[2], c[3]), ...lado(c[3], c[0]), c[0]]
    const s = simplificar(pts, 1)
    expect(s.length).toBeLessThanOrEqual(6); expect(s.length).toBeGreaterThanOrEqual(4)
    expect(Math.abs(areaHa(s) - areaHa(c))).toBeLessThan(0.05)
    expect(simplificar([[0, 0], [1, 1]], 1)).toEqual([[0, 0], [1, 1]])
  })
  it('mide distancias en metros', () => { expect(distanciaM([-33, -68.8], [-33.001, -68.8])).toBeCloseTo(111.2, 0) })
  it('una sola imagen satelital: Esri con clave, EOX 2016 sin clave', () => {
    const e = capaSatelital('abc'); expect(e.hd).toBe(true); expect(e.url).toContain('ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery'); expect(e.etiquetas).toContain('imagery/labels'); expect(e.url).toContain('token=abc'); expect(e.attr).toContain('Powered by')
    const g = capaSatelital(''); expect(g.hd).toBe(false); expect(g.url).toContain('eox.at')
    expect(capaSatelital(' ab\nc ').url).toContain('token=abc')   // sin espacios ni saltos de línea
    expect(capaSatelital(undefined).url).not.toContain('arcgisonline')   // el servicio sin clave no permite uso comercial
  })
})

import { medidasAchicadas, fotoValida, FOTO_MAX_CHARS } from '../src/lib/foto'
describe('productos propios con foto', () => {
  it('achica la foto sin deformarla ni agrandarla', () => {
    expect(medidasAchicadas(4000, 3000)).toEqual({ w: 640, h: 480 }); expect(medidasAchicadas(1080, 1920)).toEqual({ w: 360, h: 640 })
    expect(medidasAchicadas(300, 200)).toEqual({ w: 300, h: 200 }); expect(medidasAchicadas(0, 10)).toEqual({ w: 0, h: 0 })
  })
  it('la foto guardada tiene que ser una imagen chica, para que la sincronización no la rechace', () => {
    expect(fotoValida('data:image/jpeg;base64,/9j/4AAQ')).toBe(true)
    expect(fotoValida('data:text/html;base64,PHNjcmlwdD4=')).toBe(false); expect(fotoValida('javascript:alert(1)')).toBe(false)
    expect(fotoValida('data:image/jpeg;base64,' + 'A'.repeat(FOTO_MAX_CHARS))).toBe(false)
    // con la foto más grande permitida, la operación entera sigue debajo de los 64 KB del servidor
    expect(FOTO_MAX_CHARS + 2000).toBeLessThan(65536)
  })
  it('valida el producto con foto y plaga, y sin foto también vale', () => {
    const base = { n: 'Mi producto', t: 'Insecticida', c: 7, e: 14, d: 1, u: 'L/ha', pr: null }
    expect(validarProducto(base)).toBeNull(); expect(validarProducto({ ...base, plaga: 'Carpocapsa', foto: 'data:image/jpeg;base64,/9j/' })).toBeNull()
    expect(validarProducto({ ...base, foto: 'no-es-foto' })).toMatch(/foto/); expect(validarProducto({ ...base, plaga: 'x'.repeat(81) })).toMatch(/plaga/)
  })
  it('el cuaderno muestra para qué plaga fue cada aplicación', () => {
    const t = cuaderno({ temp: '2026/27', fincas: [{ id: 'a', f: { n: 'Lote 1', dest: 'mercado_interno', cols: 1, rows: 1 } }],
      curas: [{ id: 'c', f: { fecha: '2026-11-01', cu: ['a'], items: [{ p: 'x', dosis: 2, plaga: 'Carpocapsa', car: { n: 'Mi producto', c: 7, e: 14 } }], nota: '' } }],
      cosechas: [], riegos: [], entregas: [], prods: {} })
    const i = t[0].cols.indexOf('Plaga'); expect(i).toBeGreaterThan(-1); expect(t[0].filas[0][i]).toBe('Carpocapsa')
  })
})

import { repartirCuadros, validarReparto, asignarPlantas } from '../src/domain/cuadros'
describe('finca nueva con varios cultivos', () => {
  it('reparte parejo y respeta los números fijos', () => {
    expect(repartirCuadros(9, [null, null])).toEqual([5, 4])
    expect(repartirCuadros(9, [2, null, null])).toEqual([2, 4, 3])
    expect(repartirCuadros(9, [null])).toEqual([9])
  })
  it('avisa si no cierra con el total', () => {
    expect(validarReparto(9, [])).toMatch(/al menos un cultivo/)
    expect(validarReparto(9, [{ esp: 'durazno', var: '', n: 6 }, { esp: 'pera', var: '', n: 6 }])).toMatch(/suman 12/)
    expect(validarReparto(9, [{ esp: 'durazno', var: '', n: 9 }, { esp: 'pera', var: '', n: null }])).toMatch(/al menos 1/)
    expect(validarReparto(9, [{ esp: 'durazno', var: 'Elegant Lady', n: 3 }, { esp: 'pera', var: '', n: null }])).toBeNull()
  })
  it('asigna cultivo y variedad por filas, juntos', () => {
    const a = asignarPlantas(3, 2, [{ esp: 'durazno', var: ' Elegant Lady ', n: 4 }, { esp: 'ciruela', var: '', n: null }])
    expect(a.map((x) => x.esp)).toEqual(['durazno', 'durazno', 'durazno', 'durazno', 'ciruela', 'ciruela'])
    expect(a[0]).toEqual({ i: 0, j: 0, esp: 'durazno', var: 'Elegant Lady', k: 0 })
    expect(a[5].k).toBe(1)
    expect(a[4]).toMatchObject({ i: 1, j: 1 })
  })
})

import { entra, lugarPara, validarTamano, casillas, tamanoInicial, esCultivo } from '../src/domain/cuadros'
describe('plano: cuadros de distinto tamaño y elementos', () => {
  const q = (id: string, i: number, j: number, w?: number, h?: number) => ({ id, f: { i, j, w, h } })
  const qs = [q('a', 0, 0, 2, 1), q('b', 2, 0), q('c', 0, 1)]
  it('un cuadro de 2×1 ocupa dos casillas', () => { expect(casillas({ i: 0, j: 0, w: 2, h: 1 })).toEqual(['0,0', '1,0']) })
  it('no se pisa ni se sale de la grilla', () => {
    expect(entra(qs, { i: 1, j: 1 }, 3)).toBe(true)
    expect(entra(qs, { i: 1, j: 0 }, 3)).toBe(false)
    expect(entra(qs, { i: 2, j: 1, w: 2 }, 3)).toBe(false)
  })
  it('agrandar avisa si choca o no entra', () => {
    expect(validarTamano(qs, 'c', 2, 1, 3)).toBeNull()
    expect(validarTamano(qs, 'c', 1, 2, 3)).toBeNull()
    expect(validarTamano(qs, 'b', 1, 2, 3)).toBeNull()
    expect(validarTamano(qs, 'a', 3, 1, 3)).toMatch(/Choca/)
    expect(validarTamano(qs, 'b', 2, 1, 3)).toMatch(/No entra/)
    expect(validarTamano(qs, 'c', 7, 1, 12)).toMatch(/de 1 a 6/)
  })
  it('mover respeta el tamaño y solo intercambia con uno igual', () => {
    expect(mover(qs, 'c', 1, 0, 3)).toEqual([{ id: 'c', i: 1, j: 1 }])
    expect(mover(qs, 'c', 0, -1, 3)).toEqual([])                  // arriba está el de 2×1
    expect(mover([q('x', 0, 0), q('y', 1, 0)], 'x', 1, 0, 3)).toEqual([{ id: 'x', i: 1, j: 0 }, { id: 'y', i: 0, j: 0 }])
  })
  it('los elementos nuevos van al primer lugar libre; los largos ocupan la fila', () => {
    expect(tamanoInicial('pasillo', 3)).toEqual({ w: 3, h: 1 })
    expect(lugarPara(qs, 3, 1, 3)).toEqual({ i: 0, j: 2 })
    expect(lugarPara(qs, 1, 1, 3)).toEqual({ i: 1, j: 1 })
    expect(esCultivo({ tipo: 'pileta' })).toBe(false); expect(esCultivo({})).toBe(true)
  })
  it('reacomodar y huecos tienen en cuenta el tamaño', () => {
    expect(filasNecesarias([{ i: 0, j: 1, h: 2 }])).toBe(3)
    expect(lugaresLibres([{ i: 0, j: 0, w: 2 }], 3, 2)).toEqual([{ i: 2, j: 0 }, { i: 0, j: 1 }])
    const r = reacomodar([q('a', 0, 0, 3), q('b', 0, 1), q('c', 1, 1)], 2)
    expect(r).toEqual([{ id: 'a', i: 0, j: 0, w: 2 }, { id: 'b', i: 0, j: 1 }, { id: 'c', i: 1, j: 1 }])
  })
})
