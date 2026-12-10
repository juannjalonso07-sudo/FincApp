import type { Row } from './carencia'
import { derivedId } from '../lib/ids'
import { temporada } from './dates'
import type { Cuadrilla, Firma, LaborServicio, Moneda, Servicio, ServicioOk, UnidadServicio } from './types'

/** Labores que se contratan a terceros. */
export const LABORES: Record<LaborServicio, string> = {
  poda: 'Poda', pulverizacion: 'Pulverización', raleo: 'Raleo', cosecha: 'Cosecha', desmalezado: 'Desmalezado', otra: 'Otra',
}
/** Unidad en la que se paga: [singular, plural]. */
export const UNIDADES: Record<UnidadServicio, [string, string]> = { ha: ['ha', 'ha'], hora: ['hora', 'horas'], jornal: ['jornal', 'jornales'], bin: ['bin', 'bines'] }
/** Unidad con la que suele pagarse cada labor (se puede cambiar). */
export const UNIDAD_HABITUAL: Record<LaborServicio, UnidadServicio> = { poda: 'jornal', pulverizacion: 'ha', raleo: 'jornal', cosecha: 'bin', desmalezado: 'ha', otra: 'hora' }

export const unidad = (u: UnidadServicio, n: number) => UNIDADES[u]?.[n === 1 ? 0 : 1] ?? u
export const nombreLabor = (s: Pick<Servicio, 'labor' | 'laborN'>) => (s.labor === 'otra' && s.laborN ? s.laborN : LABORES[s.labor] ?? 'Labor')
export const montoDe = (s: Pick<Servicio, 'cant' | 'tarifa'>): number | null => (s.tarifa != null && s.tarifa > 0 && s.cant > 0 ? Math.round(s.cant * s.tarifa * 100) / 100 : null)
/** Id de la aprobación de una labor: siempre el mismo, así dos dispositivos no crean dos aprobaciones. */
export const okId = (servicioId: string) => derivedId(servicioId, 'ok')

/**
 * Estado de una labor para mostrar y para Costos.
 * - pendiente: nadie la aprobó todavía (o se deshizo la aprobación).
 * - cambiada: se aprobó o rechazó, pero después se corrigió cantidad, tarifa o moneda: hay que volver a mirarla.
 * - aprobada: el Dueño dio el OK; se debe. pagada: ya se pagó. rechazada: no se reconoce.
 */
export type Estado = 'pendiente' | 'cambiada' | 'aprobada' | 'rechazada' | 'pagada'
export const ESTADOS: Record<Estado, string> = { pendiente: 'Por aprobar', cambiada: 'Corregida: volver a aprobar', aprobada: 'Aprobada, a pagar', rechazada: 'Rechazada', pagada: 'Pagada' }

// Quien no ve la plata no recibe la tarifa de la aprobación (campos_plata): ahí solo se compara cantidad y moneda.
const igual = (s: Servicio, ok: ServicioOk) => ok.cant === s.cant && (ok.tarifa == null || ok.tarifa === s.tarifa) && ok.moneda === s.moneda
export function estadoDe(s: Servicio, ok: ServicioOk | null | undefined): Estado {
  if (!ok?.estado) return 'pendiente'
  if (ok.estado === 'pagado') return 'pagada'   // lo pagado, pagado está: cuenta lo que se pagó aunque después se corrija la labor
  if (!igual(s, ok)) return 'cambiada'
  return ok.estado === 'aprobado' ? 'aprobada' : 'rechazada'
}
/** Plata que cuenta como costo: la aprobada o pagada (la copia guardada al aprobar). Pendientes y rechazadas, nada. */
export function montoReconocido(s: Servicio, ok: ServicioOk | null | undefined): number | null {
  const e = estadoDe(s, ok)
  return e === 'aprobada' || e === 'pagada' ? ok!.monto : null
}

/** Aprobar tal como está cargada. null si falta la tarifa o la cantidad. */
export function aprobar(id: string, s: Servicio, yo: Firma): ServicioOk | null {
  const monto = montoDe(s); if (monto == null) return null
  return { s: id, estado: 'aprobado', cant: s.cant, tarifa: s.tarifa!, moneda: s.moneda, monto, apr: yo, motivo: '' }
}
export function rechazar(id: string, s: Servicio, yo: Firma, motivo: string): ServicioOk {
  return { s: id, estado: 'rechazado', cant: s.cant, tarifa: s.tarifa ?? 0, moneda: s.moneda, monto: 0, apr: yo, motivo: motivo.trim() }
}

export interface FormServicio { fecha: string; cu: string; cuadros: string[]; prov: string; provN: string; labor: LaborServicio | ''; laborN: string; u: UnidadServicio; cant: string; tarifa: string; moneda: Moneda; nota: string }
export const num = (t: string): number | null => { const s = t.trim().replace(/\$|\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); const n = Number(s); return s && Number.isFinite(n) ? n : null }

/** Del formulario a la labor guardada, o el error para mostrar. */
export function servicioDeForm(f: FormServicio, hoy: string, carg?: Servicio['carg']): { ok: Servicio } | { error: string } {
  if (!f.cu) return { error: 'Elegí la finca.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha) || f.fecha > hoy) return { error: 'Revisá la fecha: no puede ser futura.' }
  if (!f.prov && f.provN.trim().length < 2) return { error: 'Elegí quién hizo la labor o escribí su nombre.' }
  if (!f.labor) return { error: 'Elegí qué labor fue.' }
  if (f.labor === 'otra' && f.laborN.trim().length < 2) return { error: 'Escribí qué labor fue.' }
  const cant = num(f.cant)
  if (!(cant != null && cant > 0) || cant > 1e6) return { error: `Poné cuántas ${UNIDADES[f.u][1]} fueron (un número mayor que 0).` }
  const tarifa = f.tarifa.trim() ? num(f.tarifa) : null
  if (f.tarifa.trim() && !(tarifa != null && tarifa > 0 && tarifa < 1e10)) return { error: 'La tarifa tiene que ser un número mayor que 0, o dejala vacía si todavía no la sabés.' }
  const s: Servicio = { fecha: f.fecha, cu: f.cu, cuadros: [...new Set(f.cuadros)], prov: f.prov || null, labor: f.labor, u: f.u, cant: Math.round(cant * 100) / 100, tarifa, moneda: f.moneda }
  if (!f.prov) s.provN = f.provN.trim().replace(/\s+/g, ' ')
  if (f.labor === 'otra') s.laborN = f.laborN.trim().replace(/\s+/g, ' ')
  const nota = f.nota.trim(); if (nota) s.nota = nota
  if (carg) s.carg = carg
  return { ok: s }
}

/** Tarifa a proponer: la última que se cargó para ese contratista, labor y unidad; si es cosecha por bin, el pago por bin de la cuadrilla. */
export function tarifaSugerida(servicios: Row<Servicio>[], cuadrillas: Row<Cuadrilla>[], prov: string, labor: LaborServicio | '', u: UnidadServicio): { tarifa: number; moneda: Moneda } | null {
  if (!prov || !labor) return null
  const prev = servicios.filter((x) => x.f.prov === prov && x.f.labor === labor && x.f.u === u && x.f.tarifa && x.f.tarifa > 0).sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : -1))[0]
  if (prev) return { tarifa: prev.f.tarifa!, moneda: prev.f.moneda }
  const c = cuadrillas.find((x) => x.id === prov)
  return u === 'bin' && c?.f.tarifa ? { tarifa: c.f.tarifa, moneda: 'ARS' } : null
}

export type Monto = Partial<Record<Moneda, number>>
const suma = (a: Monto, m: Moneda, v: number) => { if (v) a[m] = Math.round(((a[m] ?? 0) + v) * 100) / 100 }

export interface CuentaProv { prov: string; nombre: string; porAprobar: number; montoPorAprobar: Monto; aPagar: Monto; pagado: Monto; labores: number }
/** Cuenta corriente con cada contratista en una temporada: lo que falta aprobar, lo aprobado a pagar y lo pagado. */
export function cuentas(servicios: Row<Servicio>[], oks: Map<string, ServicioOk>, cuadrillas: Row<Cuadrilla>[], temp: string): CuentaProv[] {
  const out = new Map<string, CuentaProv>()
  for (const s of servicios) {
    if (!s.f.fecha || temporada(s.f.fecha) !== temp) continue
    const key = s.f.prov ?? `n:${(s.f.provN ?? '').toLowerCase()}`
    const nombre = s.f.prov ? cuadrillas.find((c) => c.id === s.f.prov)?.f.n ?? 'Contratista quitado' : s.f.provN ?? 'Sin nombre'
    const c = out.get(key) ?? { prov: key, nombre, porAprobar: 0, montoPorAprobar: {}, aPagar: {}, pagado: {}, labores: 0 }
    out.set(key, c); c.labores++
    const ok = oks.get(s.id), e = estadoDe(s.f, ok)
    if (e === 'pendiente' || e === 'cambiada') { c.porAprobar++; suma(c.montoPorAprobar, s.f.moneda, montoDe(s.f) ?? 0) }
    else if (e === 'aprobada') suma(c.aPagar, ok!.moneda, ok!.monto)
    else if (e === 'pagada') suma(c.pagado, ok!.moneda, ok!.monto)
  }
  return [...out.values()].sort((a, b) => b.porAprobar - a.porAprobar || a.nombre.localeCompare(b.nombre))
}
