import { estadoRut, textoRut } from './finca'
import { cuadrosEnCarencia, estadoFinca, libreDe, type Row } from './carencia'
import { addDays, diffDays, fmtDate, temporada } from './dates'
import { fmtHora, resumenEntregas, stockBines, turnosDelDia } from './operaciones'
import type { Cosecha, Cuadro, Curacion, Entrega, Finca, Monitoreo, Producto, Riego, Tarea, Trampa, Turno } from './types'
import { avisosTrampas } from './monitoreo'

/** Todo lo que la pantalla de Inicio necesita, ya leído de la base local. */
export interface DatosInicio {
  hoy: string; fincas: Row<Finca>[]; cuadros: Row<Cuadro>[]; curas: Row<Curacion>[]; prods: Record<string, Producto>
  cosechas: Row<Cosecha>[]; riegos: Row<Riego>[]; tareas: Row<Tarea>[]; turnos: Row<Turno>[]; entregas: Row<Entrega>[]
  /** Monitoreo de plagas (opcional: las pantallas viejas no lo pasan). */
  trampas?: Row<Trampa>[]; monitoreos?: Row<Monitoreo>[]
}
export type Nivel = 'bad' | 'warn' | 'ok' | 'info'
/** Un aviso de "Para hoy": qué pasa, un detalle corto y a qué pantalla lleva. */
export interface Aviso { k: Nivel; t: string; s?: string; ir: string; fincaId?: string; icono: string }

const ORDEN: Record<Nivel, number> = { bad: 0, warn: 1, ok: 2, info: 3 }
const pl = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Nombre de una finca a partir de su id o del id de uno de sus cuadros. */
export function nombreDe(d: Pick<DatosInicio, 'fincas' | 'cuadros'>, id: string | null | undefined): string {
  if (!id) return 'Sin finca'
  const f = d.fincas.find((x) => x.id === id); if (f) return f.f.n
  const c = d.cuadros.find((x) => x.id === id); const fc = c && d.fincas.find((x) => x.id === c.f.finca_id)
  return fc ? fc.f.n : 'Finca borrada'
}

/** Avisos de hoy ordenados por urgencia: atrasos primero, después lo que toca hoy, después lo que viene. */
export function avisosDeHoy(d: DatosInicio): Aviso[] {
  const out: Aviso[] = [], { hoy } = d
  const abiertas = d.tareas.filter((t) => !t.f.hecha)
  const atrasadas = abiertas.filter((t) => t.f.fecha < hoy), deHoy = abiertas.filter((t) => t.f.fecha === hoy)
  if (atrasadas.length) out.push({ k: 'warn', icono: 'tareas', ir: 'tareas', t: pl(atrasadas.length, 'tarea atrasada', 'tareas atrasadas'), s: atrasadas.slice(0, 2).map((t) => t.f.t).join(' · ') + (atrasadas.length > 2 ? '…' : '') })
  if (deHoy.length > 2) out.push({ k: 'info', icono: 'tareas', ir: 'tareas', t: `${deHoy.length} tareas para hoy`, s: deHoy.slice(0, 2).map((t) => t.f.t).join(' · ') + '…' })
  else for (const t of deHoy) out.push({ k: 'info', icono: 'tareas', ir: 'tareas', t: t.f.t, s: ['Tarea de hoy', t.f.cu ? nombreDe(d, t.f.cu) : '', t.f.resp?.n ? `a cargo de ${t.f.resp.n}` : ''].filter(Boolean).join(' · ') })

  for (const t of turnosDelDia(d.turnos, hoy)) out.push({ k: 'info', icono: 'riego', ir: 'riego', fincaId: t.f.cu, t: `Riego de ${fmtHora(t.ini)} a ${fmtHora(t.fin)} en ${nombreDe(d, t.f.cu)}`, s: t.f.resp ? `A cargo de ${t.f.resp}` : 'Turno de riego de hoy' })

  for (const f of d.fincas) {
    const L = libreDe(f.id, f.f.dest, d.curas, d.prods); if (!L) continue
    const falta = diffDays(hoy, L.fecha)
    if (falta === 0) out.push({ k: 'ok', icono: 'cosecha', ir: 'cosecha', fincaId: f.id, t: `${f.f.n} ya se puede cosechar`, s: `Hoy terminó la carencia de ${L.producto}` })
    else if (falta > 0 && falta <= 3) out.push({ k: 'info', icono: 'curacion', ir: 'cosecha', fincaId: f.id, t: `${f.f.n} queda libre ${falta === 1 ? 'mañana' : `en ${falta} días`}`, s: `Carencia de ${L.producto} hasta el ${fmtDate(L.fecha)}` })
  }

  for (const f of d.fincas) {
    const r = estadoRut(f.f.rutVto, hoy); if (!r || r.estado === 'vigente') continue
    out.push({ k: r.estado === 'vencido' ? 'warn' : 'info', icono: 'fincas', ir: 'fincas', fincaId: f.id, t: `${textoRut(r)} · ${f.f.n}`, s: r.estado === 'vencido' ? 'Renovalo y cargá la fecha nueva en Fincas' : `Vence el ${fmtDate(f.f.rutVto!)}` })
  }

  if (d.trampas?.length) for (const a of avisosTrampas(d.trampas, d.monitoreos ?? [], hoy, (id) => nombreDe(d, id))) out.push({ k: a.k, icono: 'monitoreo', ir: 'monitoreo', fincaId: a.fincaId, t: a.t, s: a.s })

  const stock = stockBines(d.cosechas, d.entregas)
  for (const [cu, n] of Object.entries(stock)) if (n > 0) out.push({ k: 'info', icono: 'entregas', ir: 'entregas', fincaId: cu, t: `${pl(n, 'bin', 'bines')} de ${nombreDe(d, cu)} sin entregar`, s: 'Cosechados pero todavía sin remito' })

  return out.map((a, i) => ({ a, i })).sort((x, y) => ORDEN[x.a.k] - ORDEN[y.a.k] || x.i - y.i).map((x) => x.a)
}

/** Números de la temporada en curso (julio a junio). */
export function resumenTemporada(d: DatosInicio) {
  const temp = temporada(d.hoy), enTemp = <T extends { fecha: string }>(r: Row<T>[]) => r.filter((x) => temporada(x.f.fecha) === temp)
  const cos = enTemp(d.cosechas), cur = enTemp(d.curas), rie = enTemp(d.riegos)
  return {
    temp,
    bines: cos.reduce((s, c) => s + (c.f.n || 0), 0),
    kg: cos.reduce((s, c) => s + (c.f.n || 0) * (c.f.kgBin || 0), 0),
    curas: cur.length,
    m3: Math.round(rie.reduce((s, r) => s + (r.f.m3 || 0), 0)),
    aCobrar: resumenEntregas(d.entregas, temp).pendiente,
  }
}

export interface Movimiento { id: string; fecha: string; icono: string; t: string; s: string; ir: string }
/** Lo último que se cargó (curas, cosechas, riegos y entregas), del más nuevo al más viejo. */
export function ultimosMovimientos(d: DatosInicio, n = 5): Movimiento[] {
  const m: Movimiento[] = []
  for (const c of d.curas) {
    const prods = c.f.items.map((it) => (it.car ?? d.prods[it.p])?.n).filter(Boolean)
    const donde = [...new Set(c.f.cu.map((x) => nombreDe(d, x)))].join(', ')
    m.push({ id: c.id, fecha: c.f.fecha, icono: 'curacion', ir: 'curacion', t: `Cura en ${donde}`, s: prods.join(' + ') || 'Sin producto' })
  }
  for (const c of d.cosechas) m.push({ id: c.id, fecha: c.f.fecha, icono: 'cosecha', ir: 'cosecha', t: `Cosecha en ${nombreDe(d, c.f.cu)}`, s: `${pl(c.f.n, 'bin', 'bines')}${c.f.kgBin ? ` · ${(c.f.n * c.f.kgBin).toLocaleString('es-AR')} kg` : ''}` })
  for (const r of d.riegos) m.push({ id: r.id, fecha: r.f.fecha, icono: 'riego', ir: 'riego', t: `Riego en ${nombreDe(d, r.f.cu)}`, s: `${String(r.f.horas).replace('.', ',')} h${r.f.mm ? ` · ${String(r.f.mm).replace('.', ',')} mm` : ''}` })
  for (const e of d.entregas) m.push({ id: e.id, fecha: e.f.fecha, icono: 'entregas', ir: 'entregas', t: `Entrega a ${e.f.comprador}`, s: `${pl(e.f.bins, 'bin', 'bines')} de ${nombreDe(d, e.f.cu)}` })
  return m.filter((x) => x.fecha <= addDays(d.hoy, 1)).sort((a, b) => (a.fecha === b.fecha ? (a.id < b.id ? 1 : -1) : a.fecha < b.fecha ? 1 : -1)).slice(0, n)
}

/** Estado de cosecha de cada finca: primero las que esperan, y entre ellas las que menos les falta. */
export function estadoFincas(d: DatosInicio) {
  return d.fincas.map((f) => {
    const e = estadoFinca(libreDe(f.id, f.f.dest, d.curas, d.prods), d.hoy), qs = d.cuadros.filter((c) => c.f.finca_id === f.id).map((c) => c.id)
    const qc = e.libre ? 0 : cuadrosEnCarencia(f.id, f.f.dest, qs, d.curas, d.prods, d.hoy).length   // si la cura fue en algunos cuadros, el resto se puede cosechar
    return { f, e, parcial: qc > 0 && qc < qs.length ? `${qc} de ${qs.length} cuadros` : '' }
  })
    .sort((a, b) => Number(a.e.libre) - Number(b.e.libre) || a.e.faltan - b.e.faltan || a.f.f.n.localeCompare(b.f.f.n))
}
