import type { Row } from './carencia'
import { cuadrosDeCura, diasCarencia } from './carencia'
import { cuadrosDeFert, METODOS, unidadesFert, type Unidades } from './fertilizacion'
import { m3PorCuadro } from './riego'
import { ORGANOS, nombrePlaga, pctObs, porSemana } from './monitoreo'
import { addDays, diffDays, temporada } from './dates'
import { DEST, type Cosecha, type Cuadro, type Curacion, type Dest, type Fertilizacion, type Fertilizante, type Monitoreo, type Producto, type Riego, type Tarea, type Trampa } from './types'

/** Historial de un cuadro: todo lo que se le hizo (curas, fertilizaciones, riegos, monitoreo, cosechas y tareas) en una sola lista.
 *  Lo pidió el ingeniero agrónomo para no saltar de sección en sección. */

export { haNeta, validarHaNeta } from './cuadros'
import { haNeta } from './cuadros'

export type TipoEvento = 'cura' | 'fert' | 'riego' | 'monitoreo' | 'cosecha' | 'tarea'
export const TIPOS_EVENTO: Record<TipoEvento, string> = { cura: 'Curas', fert: 'Fertilización', riego: 'Riego', monitoreo: 'Monitoreo', cosecha: 'Cosecha', tarea: 'Tareas' }
/** Página de la app donde se carga o se corrige cada tipo. */
export const PAGINA_EVENTO: Record<TipoEvento, string> = { cura: 'curacion', fert: 'fertilizacion', riego: 'riego', monitoreo: 'monitoreo', cosecha: 'cosecha', tarea: 'tareas' }

/** Un renglón del historial. `toda`: se cargó para toda la finca (no eligieron cuadros), así que alcanza a este también.
 *  `alerta`: algo para mirar (cosecha en carencia, trampa sobre el umbral, tarea vencida). */
export interface Evento { tipo: TipoEvento; id: string; fecha: string; titulo: string; detalle: string[]; toda: boolean; alerta?: string }

export interface DatosHistorial {
  cuadros: Row<Cuadro>[]
  curas: Row<Curacion>[]; productos: Record<string, Producto>
  ferts: Row<Fertilizacion>[]; fertilizantes: Record<string, Fertilizante>
  riegos: Row<Riego>[]; mons: Row<Monitoreo>[]; trampas: Row<Trampa>[]
  cosechas: Row<Cosecha>[]; tareas: Row<Tarea>[]
  /** Destino habitual de la finca (para la carencia). */
  dest: Dest
}

const n1 = (x: number) => x.toLocaleString('es-AR', { maximumFractionDigits: 1 })
const n0 = (x: number) => Math.round(x).toLocaleString('es-AR')
const ordDesc = (a: Evento, b: Evento) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.tipo.localeCompare(b.tipo))
/** ¿Una lista de cuadros (vacía = toda la finca) incluye a este? */
const alcanza = (sel: string[] | null | undefined, id: string) => ({ si: !sel?.length || sel.includes(id), toda: !sel?.length })

/** Kilos de una cosecha que le tocan al cuadro: se reparten por superficie entre los cuadros cosechados (como en Costos). */
export function kgDelCuadro(c: Cosecha, cuadroId: string, cuadros: Row<Cuadro>[]): number {
  const deFinca = cuadros.filter((q) => q.f.finca_id === c.cu && !q.f.tipo)
  const qs = c.cuadros?.length ? deFinca.filter((q) => c.cuadros!.includes(q.id)) : deFinca
  if (!qs.some((q) => q.id === cuadroId)) return 0
  const kg = c.n * c.kgBin, ha = qs.reduce((s, q) => s + (Number(q.f.ha) || 0), 0), yo = qs.find((q) => q.id === cuadroId)!
  return ha > 0 ? (kg * (Number(yo.f.ha) || 0)) / ha : kg / qs.length
}

/** Todo lo que se le hizo a un cuadro, del más nuevo al más viejo. */
export function historialCuadro(cuadroId: string, d: DatosHistorial, hoy: string): Evento[] {
  const q = d.cuadros.find((c) => c.id === cuadroId); if (!q) return []
  const finca = q.f.finca_id, out: Evento[] = []

  for (const c of d.curas) {
    if (!c.f.cu.includes(finca)) continue
    const a = alcanza(cuadrosDeCura(c.f, finca), cuadroId); if (!a.si) continue
    const items = c.f.items.map((it) => { const p = d.productos[it.p], n = it.car?.n ?? p?.n ?? 'Producto quitado'; return `${n} ${n1(it.dosis)} ${p?.u ?? ''}`.trim() + (it.plaga ? ` (${it.plaga})` : '') })
    const dias = Math.max(0, ...c.f.items.map((it) => { const car = it.car ?? d.productos[it.p]; return car ? diasCarencia(car, d.dest) : 0 }))
    const libre = addDays(c.f.fecha, dias)
    out.push({ tipo: 'cura', id: c.id, fecha: c.f.fecha, titulo: 'Curación', toda: a.toda,
      detalle: [items.join(' · '), [c.f.caldo != null ? `Caldo ${n0(c.f.caldo)} L/ha` : '', c.f.apl ? `Aplicó ${c.f.apl}` : '', c.f.resp ? `Indicó ${c.f.resp}` : ''].filter(Boolean).join(' · '), dias > 0 ? (libre > hoy ? `En carencia hasta el ${libre.split('-').reverse().join('/')}` : `Carencia de ${dias} días (cumplida)`) : '', c.f.nota].filter(Boolean) as string[] })
  }

  for (const x of d.ferts) {
    if (!x.f.cu.includes(finca)) continue
    const a = alcanza(cuadrosDeFert(x.f, finca), cuadroId); if (!a.si) continue
    const items = x.f.items.map((it) => { const g = it.g ?? d.fertilizantes[it.p]; return `${g?.n ?? 'Fertilizante quitado'} ${n1(it.dosis)} ${g?.u ?? ''}`.trim() })
    const u = unidadesFert(x.f, d.fertilizantes)
    out.push({ tipo: 'fert', id: x.id, fecha: x.f.fecha, titulo: `Fertilización${METODOS[x.f.met] ? ` · ${METODOS[x.f.met].toLowerCase()}` : ''}`, toda: a.toda,
      detalle: [items.join(' · '), u.N || u.P || u.K ? `N ${n1(u.N)} · P₂O₅ ${n1(u.P)} · K₂O ${n1(u.K)} kg/ha${u.incompleto ? ' (falta algún dato)' : ''}` : '', x.f.apl ? `Aplicó ${x.f.apl}` : '', x.f.nota].filter(Boolean) as string[] })
  }

  for (const r of d.riegos) {
    if (r.f.cu !== finca) continue
    const a = alcanza(r.f.cuadros, cuadroId); if (!a.si) continue
    const m3 = m3PorCuadro(r.f, d.cuadros)[cuadroId], ha = Number(q.f.ha) || 0
    out.push({ tipo: 'riego', id: r.id, fecha: r.f.fecha, titulo: 'Riego', toda: a.toda,
      detalle: [[r.f.horas ? `${n1(r.f.horas)} h` : '', m3 != null ? `${n0(m3)} m³ en este cuadro` : '', m3 != null && ha > 0 ? `${n1(m3 / (ha * 10))} mm` : ''].filter(Boolean).join(' · ')].filter(Boolean) })
  }

  const trampasAqui = new Map(d.trampas.filter((t) => t.f.cuadro === cuadroId).map((t) => [t.id, t]))
  for (const m of d.mons) {
    if (m.f.cu !== finca) continue
    const det: string[] = [], alertas: string[] = []
    let toda = true, algo = false
    for (const l of m.f.lect ?? []) {
      const t = trampasAqui.get(l.t); if (!t) continue
      algo = true; toda = false
      const ant = [...d.mons].filter((o) => o.f.fecha < m.f.fecha && o.f.lect?.some((x) => x.t === l.t)).sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : -1))[0]
      const desde = ant?.f.fecha ?? t.f.inst, sem = porSemana(l.n, desde ? diffDays(desde, m.f.fecha) : null), umbral = l.g?.umbral ?? t.f.umbral ?? null
      det.push(`Trampa ${l.g?.n ?? t.f.n} (${nombrePlaga(l.g?.plaga ?? t.f.plaga, l.g?.pn ?? t.f.pn)}): ${l.n} capturas${sem != null && sem !== l.n ? `, ${n1(sem)} por semana` : ''}`)
      if (umbral != null && sem != null && sem >= umbral) alertas.push(`Pasó el umbral de ${umbral} por semana`)
    }
    for (const o of m.f.obs ?? []) {
      const a = alcanza(o.cuadros, cuadroId); if (!a.si) continue
      algo = true; if (!a.toda) toda = false
      det.push(`${nombrePlaga(o.plaga, o.pn)}: ${o.con} de ${o.rev} ${(ORGANOS[o.org] ?? ORGANOS.plantas)[1]}${pctObs(o) != null ? ` (${n1(pctObs(o)!)} %)` : ''}`)
    }
    for (const f of m.f.fen ?? []) {
      if (f.esp !== q.f.esp) continue
      const a = alcanza(f.cuadros, cuadroId); if (!a.si) continue
      algo = true; if (!a.toda) toda = false
      det.push(`Estado fenológico: ${f.et}`)
    }
    if (!algo) continue
    out.push({ tipo: 'monitoreo', id: m.id, fecha: m.f.fecha, titulo: 'Monitoreo', toda, detalle: [...det, m.f.quien ? `Monitoreó ${m.f.quien}` : '', m.f.nota].filter(Boolean), ...(alertas.length ? { alerta: alertas.join('. ') } : {}) })
  }

  for (const c of d.cosechas) {
    if (c.f.cu !== finca) continue
    const a = alcanza(c.f.cuadros, cuadroId); if (!a.si) continue
    const kg = kgDelCuadro(c.f, cuadroId, d.cuadros)
    out.push({ tipo: 'cosecha', id: c.id, fecha: c.f.fecha, titulo: `Cosecha · ${DEST[c.f.dest] ?? ''}`.replace(/ · $/, ''), toda: a.toda,
      detalle: [a.toda || (c.f.cuadros?.length ?? 0) > 1 ? `Unos ${n0(kg)} kg de este cuadro (de ${c.f.n} bines, ${n0(c.f.n * c.f.kgBin)} kg en total)` : `${c.f.n} bines · ${n0(kg)} kg`],
      ...(c.f.carencia ? { alerta: `Cosechada en carencia: ${c.f.carencia.motivo}` } : {}) })
  }

  for (const t of d.tareas) {
    if (t.f.cu !== finca) continue
    const a = alcanza(t.f.cuadros, cuadroId); if (!a.si) continue
    out.push({ tipo: 'tarea', id: t.id, fecha: t.f.fecha, titulo: `Tarea: ${t.f.t}`, toda: a.toda,
      detalle: [[t.f.hecha ? 'Hecha' : 'Pendiente', t.f.resp?.n ? `a cargo de ${t.f.resp.n}` : ''].filter(Boolean).join(', '), t.f.nota ?? ''].filter(Boolean),
      ...(!t.f.hecha && t.f.fecha < hoy ? { alerta: 'Vencida' } : {}) })
  }

  return out.sort(ordDesc)
}

/** Lo que pasó en el cuadro en una temporada (julio a junio), para la cabecera del historial. */
export interface ResumenCuadro {
  curas: number; fertilizaciones: number; riegos: number; monitoreos: number; cosechas: number
  /** Unidades de N, P₂O₅ y K₂O por ha que recibió el cuadro. */
  npk: Unidades & { incompleto: boolean }
  m3: number; mm: number; horas: number
  kg: number
  /** Kilos por hectárea neta (lo plantado). null si no hubo cosecha o no hay superficie. */
  kgHa: number | null
}

export function resumenCuadro(cuadroId: string, d: DatosHistorial, temp: string): ResumenCuadro {
  const q = d.cuadros.find((c) => c.id === cuadroId)
  const r: ResumenCuadro = { curas: 0, fertilizaciones: 0, riegos: 0, monitoreos: 0, cosechas: 0, npk: { N: 0, P: 0, K: 0, incompleto: false }, m3: 0, mm: 0, horas: 0, kg: 0, kgHa: null }
  if (!q) return r
  const enT = (f: string) => temporada(f) === temp, finca = q.f.finca_id
  for (const c of d.curas) if (enT(c.f.fecha) && c.f.cu.includes(finca) && alcanza(cuadrosDeCura(c.f, finca), cuadroId).si) r.curas++
  for (const x of d.ferts) if (enT(x.f.fecha) && x.f.cu.includes(finca) && alcanza(cuadrosDeFert(x.f, finca), cuadroId).si) {
    r.fertilizaciones++
    const u = unidadesFert(x.f, d.fertilizantes); r.npk.N += u.N; r.npk.P += u.P; r.npk.K += u.K; if (u.incompleto) r.npk.incompleto = true
  }
  for (const x of d.riegos) if (enT(x.f.fecha) && x.f.cu === finca && alcanza(x.f.cuadros, cuadroId).si) { r.riegos++; r.horas += x.f.horas || 0; r.m3 += m3PorCuadro(x.f, d.cuadros)[cuadroId] ?? 0 }
  for (const c of d.cosechas) if (enT(c.f.fecha) && c.f.cu === finca && alcanza(c.f.cuadros, cuadroId).si) { r.cosechas++; r.kg += kgDelCuadro(c.f, cuadroId, d.cuadros) }
  const ev = historialCuadro(cuadroId, { ...d, curas: [], ferts: [], riegos: [], cosechas: [], tareas: [], mons: d.mons.filter((m) => enT(m.f.fecha)) }, '')
  r.monitoreos = ev.length
  const ha = Number(q.f.ha) || 0, neta = haNeta(q.f)
  const rd = (x: number) => Math.round(x * 100) / 100
  r.npk = { N: rd(r.npk.N), P: rd(r.npk.P), K: rd(r.npk.K), incompleto: r.npk.incompleto }
  r.m3 = Math.round(r.m3); r.mm = ha > 0 ? Math.round(r.m3 / (ha * 10)) : 0; r.kg = Math.round(r.kg)
  r.kgHa = r.kg > 0 && neta > 0 ? Math.round(r.kg / neta) : null
  return r
}

/** Temporadas con algo cargado para el cuadro, de la más nueva a la más vieja (siempre incluye la actual). */
export function temporadasDelCuadro(ev: Evento[], hoy: string): string[] {
  return [...new Set([temporada(hoy), ...ev.map((e) => temporada(e.fecha))])].sort().reverse()
}
