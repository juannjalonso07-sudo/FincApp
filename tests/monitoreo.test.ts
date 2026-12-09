import { describe, expect, it } from 'vitest'
import { avisosTrampas, escalaDe, estadoTrampa, fenDeForm, fenologiaActual, historialTrampa, lecturasDeForm, nombrePlaga, pctObs, plagasPara, porSemana, proximoNombre, resumenMonitoreo, trampaDeForm, validarLecturas, validarObs, formTrampaVacio } from '../src/domain/monitoreo'
import { cuaderno } from '../src/domain/reportes'
import { avisosDeHoy } from '../src/domain/inicio'
import type { Cuadro, Monitoreo, Trampa } from '../src/domain/types'

const T = (f: Partial<Trampa> = {}, id = 't1') => ({ id, f: { n: 'T1', finca_id: 'a', plaga: 'carpocapsa', inst: '2026-11-01', umbral: 3, activa: true, ...f } as Trampa })
const M = (id: string, fecha: string, f: Partial<Monitoreo> = {}) => ({ id, f: { fecha, cu: 'a', nota: '', ...f } as Monitoreo })
const Q = (id: string, esp: string, i = 0): { id: string; f: Cuadro } => ({ id, f: { finca_id: 'a', i, j: 0, ha: 1, esp, var: '', anio: 2020, dens: null, estado: 'produccion', nota: '' } })

describe('trampas', () => {
  it('pasa las capturas a "por semana" según los días entre lecturas', () => {
    expect(porSemana(2, 3)).toBe(4.7)
    expect(porSemana(6, 14)).toBe(3)
    expect(porSemana(5, null)).toBe(5)
    expect(porSemana(5, 0)).toBeNull()
  })
  it('historial: la primera lectura cuenta desde la colocación y el resto desde la anterior', () => {
    const h = historialTrampa(T(), [M('m2', '2026-11-11', { lect: [{ t: 't1', n: 6 }] }), M('m1', '2026-11-08', { lect: [{ t: 't1', n: 7 }] }), M('m0', '2026-11-09', { lect: [{ t: 'otra', n: 99 }] })])
    expect(h.map((x) => [x.fecha, x.dias, x.sem])).toEqual([['2026-11-08', 7, 7], ['2026-11-11', 3, 14]])
  })
  it('avisa cuando la última lectura pasa el umbral, la cápsula vence o el piso se llena (ISCAMEN: más de 50 de carpocapsa)', () => {
    const mons = [M('m1', '2026-11-20', { lect: [{ t: 't1', n: 30, piso: true }] }), M('m2', '2026-11-27', { lect: [{ t: 't1', n: 30 }] }), M('m3', '2026-12-04', { lect: [{ t: 't1', n: 25, cap: true }] })]
    const e = estadoTrampa(T({ capDias: 30 }), mons, '2026-12-08')
    expect(e.supera).toBe(true); expect(e.ultima?.sem).toBe(25)
    expect(e.enPiso).toBe(55); expect(e.pisoLleno).toBe(true)
    expect(e.capVence).toBe('2027-01-03'); expect(e.capVencida).toBe(false)
    expect(estadoTrampa(T({ capDias: 30 }), [], '2026-12-08').capVencida).toBe(true)
    expect(estadoTrampa(T({ umbral: null }), mons, '2026-12-08').supera).toBe(false)
    const av = avisosTrampas([T()], mons, '2026-12-08', () => 'Lote 1')
    expect(av[0]).toMatchObject({ k: 'warn', t: 'Carpocapsa pasó el umbral en Lote 1' })
    expect(avisosTrampas([T()], mons, '2026-12-20', () => 'Lote 1').some((a) => a.k === 'warn')).toBe(false)   // lectura vieja: no avisa
    expect(avisosTrampas([T({ activa: false })], mons, '2026-12-08', () => '').length).toBe(0)
  })
  it('valida el formulario de la trampa y propone el próximo nombre', () => {
    const f = formTrampaVacio('a', '2026-12-09')
    expect(trampaDeForm(f, '2026-12-09')).toEqual({ error: 'Elegí qué plaga monitorea la trampa.' })
    expect(trampaDeForm({ ...f, plaga: 'carpocapsa', n: 'T1', umbral: '2,5' }, '2026-12-09')).toMatchObject({ ok: { umbral: 2.5, capDias: null, cuadro: null } })
    expect('error' in trampaDeForm({ ...f, plaga: 'carpocapsa', n: 'T1', capDias: '2,5' }, '2026-12-09')).toBe(true)
    expect('error' in trampaDeForm({ ...f, plaga: 'otra', n: 'T1' }, '2026-12-09')).toBe(true)
    expect(proximoNombre([T(), T({ n: 't3' }, 't3')], 'a')).toBe('T2')
  })
  it('las lecturas guardan una copia de la trampa y saltean las vacías', () => {
    const l = lecturasDeForm([{ t: 't1', n: '4', cap: true, piso: false }, { t: 't2', n: '', cap: false, piso: false }], { t1: T().f })
    expect(l).toEqual([{ t: 't1', n: 4, cap: true, g: { n: 'T1', plaga: 'carpocapsa', umbral: 3 } }])
    expect(validarLecturas([{ n: '-1' }])).toBeTruthy(); expect(validarLecturas([{ n: '' }, { n: '0' }])).toBeNull()
  })
})

describe('observaciones y fenología', () => {
  it('porcentaje de daño y validación', () => {
    expect(pctObs({ rev: 250, con: 3 })).toBe(1.2)
    expect(validarObs({ plaga: 'grafolita', pn: '', rev: '10', con: '11' })).toMatch(/no pueden ser más/)
    expect(validarObs({ plaga: 'grafolita', pn: '', rev: '10', con: '0' })).toBeNull()
    expect(nombrePlaga('otra', 'Bicho del cesto')).toBe('Bicho del cesto')
  })
  it('las plagas se filtran por cultivo (las generales van siempre)', () => {
    const vid = plagasPara(['vid'], true)
    expect(vid).toContain('lobesia'); expect(vid).not.toContain('carpocapsa')
    expect(plagasPara(['manzana'])).toEqual(expect.arrayContaining(['carpocapsa', 'aranuela', 'oidio']))
  })
  it('cada cultivo usa su escala y el último estado vale para sus cuadros', () => {
    expect(escalaDe('vid').estados.find((e) => e.k === 'M')?.n).toBe('M · Envero')
    expect(escalaDe('pera').escala).toBe('Fleckinger'); expect(escalaDe('kiwi').escala).toBe('general')
    const qs = [Q('q1', 'manzana'), Q('q2', 'manzana', 1), Q('q3', 'pera', 2)]
    const mons = [M('m1', '2026-10-01', { fen: fenDeForm([{ esp: 'manzana', est: 'F2', cuadros: [] }, { esp: 'pera', est: '', cuadros: [] }]) }), M('m2', '2026-10-20', { fen: fenDeForm([{ esp: 'manzana', est: 'H', cuadros: ['q2'] }]) })]
    const a = fenologiaActual(qs, mons)
    expect(a.q1.et).toBe('F2 · Plena floración'); expect(a.q2.et).toBe('H · Fruto cuajado'); expect(a.q3).toBeUndefined()
    expect(resumenMonitoreo(mons[0].f)).toBe('fenología')
  })
})

describe('cuaderno e Inicio', () => {
  const fincas = [{ id: 'a', f: { n: 'Lote 1', dest: 'mercado_interno' as const, cols: 3, rows: 1 } }]
  const mons = [M('m1', '2026-11-08', { quien: 'Ana', lect: [{ t: 't1', n: 7 }], obs: [{ plaga: 'carpocapsa', org: 'frutos', rev: 250, con: 3, cuadros: ['q2'] }], fen: [{ esp: 'manzana', est: 'H', et: 'H · Fruto cuajado' }] }), M('m2', '2026-11-11', { lect: [{ t: 't1', n: 6 }] })]
  it('salen las trampas, las observaciones y la fenología, aunque la trampa se haya quitado', () => {
    const tabla = (t: ReturnType<typeof cuaderno>, n: string) => t.find((x) => x.titulo === n)!
    const t = cuaderno({ temp: '2026/27', fincas, cuadros: [Q('q1', 'manzana'), Q('q2', 'manzana', 1)], curas: [], cosechas: [], riegos: [], entregas: [], prods: {}, mons, trampas: { t1: T().f } })
    const tr = tabla(t, 'Monitoreo de trampas')
    expect(tr.filas[1].slice(0, 10)).toEqual(['11/11/2026', 'Lote 1', 'T1', '', 'Carpocapsa', 6, 3, 14, 3, 'Sí'])
    expect(tabla(t, 'Observaciones de plagas en planta').filas[0].slice(2, 8)).toEqual(['2', 'Carpocapsa', 'frutos', 250, 3, 1.2])
    expect(tabla(t, 'Estados fenológicos').filas[0]).toEqual(['08/11/2026', 'Lote 1', 'Manzana', 'Todos los del cultivo', 'H · Fruto cuajado', 'Fleckinger', 'Ana'])
    const sinTrampa = cuaderno({ temp: '2026/27', fincas, curas: [], cosechas: [], riegos: [], entregas: [], prods: {}, mons: [M('m3', '2026-11-08', { lect: [{ t: 'x', n: 2, g: { n: 'T9', plaga: 'grafolita', umbral: null } }] })] })
    expect(tabla(sinTrampa, 'Monitoreo de trampas').filas[0].slice(2, 5)).toEqual(['T9', '', 'Grafolita'])
  })
  it('Inicio avisa la trampa que pasó el umbral', () => {
    const av = avisosDeHoy({ hoy: '2026-11-12', fincas, cuadros: [], curas: [], prods: {}, cosechas: [], riegos: [], tareas: [], turnos: [], entregas: [], trampas: [T()], monitoreos: mons })
    expect(av[0]).toMatchObject({ k: 'warn', ir: 'monitoreo', t: 'Carpocapsa pasó el umbral en Lote 1' })
  })
})
