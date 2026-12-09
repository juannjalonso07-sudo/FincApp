import type { Row } from './carencia'
import type { Cuadro, Riego } from './types'

/** m³ aplicados = horas × caudal (L/s) × 3,6. mm = m³ / (ha × 10). */
export function calcRiego(horas: number, caudalLs: number, ha: number) {
  const m3 = horas * caudalLs * 3.6
  return { m3: Math.round(m3 * 10) / 10, mm: ha > 0 ? Math.round((m3 / (ha * 10)) * 10) / 10 : 0 }
}

// ---------- cómo se riega cada finca (se configura una vez) ----------

/** goteo y microaspersión: por emisores (goteros/microaspersores) y su caudal en L/h. aspersión: aspersores en un marco, con su caudal en L/h.
 *  surco: surco o manto con el turno de Irrigación: el caudal que entra (L/s) se reparte entre los cuadros regados. */
export type MetodoRiego = 'goteo' | 'micro' | 'aspersion' | 'surco'
export const METODOS: Record<MetodoRiego, { n: string; s: string }> = {
  goteo: { n: 'Goteo', s: 'Goteros en la hilera' },
  micro: { n: 'Microaspersión', s: 'Microaspersores o microjet' },
  aspersion: { n: 'Aspersión', s: 'Aspersores en un marco fijo' },
  surco: { n: 'Surco o manto', s: 'Turno de Irrigación, hijuela o pozo' },
}
/** Datos de un sistema de riego. Goteo: `gpp` goteros por planta o `gpm` goteros por metro de hilera, y `qg` L/h de cada gotero.
 *  Microaspersión: `epp` emisores por planta (0,5 = uno cada dos plantas) y `qg` L/h. Aspersión: `ax`×`ay` metros entre aspersores y `qg` L/h.
 *  Surco: `caudal` en L/s (el de la hijuela o el pozo durante el turno). */
export interface SistemaRiego { met?: MetodoRiego; caudal?: number | null; gpp?: number | null; gpm?: number | null; qg?: number | null; epp?: number | null; ax?: number | null; ay?: number | null }
/** Registro `riegocfg` (id = derivedId(fincaId, 'riegocfg')). Lo de la finca vale para todos sus cuadros; `por[cuadroId]` es un cuadro que riega distinto.
 *  Las configuraciones viejas solo tienen `caudal`: se leen como surco (así calculaba la app antes). */
/** `costoM3`/`m3m`: costo del agua por m³ y su moneda (los carga la pantalla Costos). */
export interface RiegoCfg extends SistemaRiego { finca_id: string; por?: Record<string, SistemaRiego>; costoM3?: number | null; m3m?: 'ARS' | 'USD' }

/** Rangos razonables por dato, para no guardar un error de tipeo (40 en vez de 4). */
export const RANGOS: Record<string, [number, number]> = { caudal: [0.1, 5000], gpp: [0.1, 50], gpm: [0.1, 10], epp: [0.1, 10], ax: [1, 60], ay: [1, 60], qgoteo: [0.1, 30], qmicro: [5, 500], qaspersion: [50, 20000] }

/** El sistema que usa un cuadro: el propio si tiene, si no el de la finca. Una config vieja (solo caudal) es surco. */
export function sistemaDe(cfg: RiegoCfg | undefined, cuadroId: string): SistemaRiego | null {
  const propio = cfg?.por?.[cuadroId]
  if (propio?.met) return propio
  if (!cfg) return null
  if (cfg.met) return cfg
  return cfg.caudal ? { met: 'surco', caudal: cfg.caudal } : null
}

const pos = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0
const r1 = (n: number) => Math.round(n * 10) / 10

/** Qué le falta a un sistema para poder calcular (vacío = está completo). Usa el marco y las plantas por ha del cuadro si hace falta. */
export function faltaSistema(s: SistemaRiego | null, c?: Cuadro): string[] {
  if (!s?.met) return ['cómo se riega']
  const f: string[] = []
  if (s.met === 'surco') { if (!pos(s.caudal)) f.push('el caudal en litros por segundo'); return f }
  if (!pos(s.qg)) f.push(s.met === 'goteo' ? 'los litros por hora de cada gotero' : s.met === 'micro' ? 'los litros por hora de cada microaspersor' : 'los litros por hora de cada aspersor')
  if (s.met === 'goteo') {
    if (pos(s.gpm)) { if (c && !pos(c.dh)) f.push('la distancia entre hileras del cuadro (marco)') }
    else if (pos(s.gpp)) { if (c && !pos(c.dens)) f.push('las plantas por hectárea del cuadro') }
    else f.push('cuántos goteros hay por planta o por metro')
  }
  if (s.met === 'micro') { if (!pos(s.epp)) f.push('cuántos microaspersores hay por planta'); else if (c && !pos(c.dens)) f.push('las plantas por hectárea del cuadro') }
  if (s.met === 'aspersion' && !(pos(s.ax) && pos(s.ay))) f.push('la distancia entre aspersores')
  return f
}

/** Emisores por hectárea de un sistema por emisores en un cuadro (null si falta algo). */
export function emisoresHa(s: SistemaRiego, c: Cuadro): number | null {
  if (s.met === 'goteo') { if (pos(s.gpm)) return pos(c.dh) ? s.gpm * (10000 / c.dh) : null; return pos(s.gpp) && pos(c.dens) ? s.gpp * c.dens : null }
  if (s.met === 'micro') return pos(s.epp) && pos(c.dens) ? s.epp * c.dens : null
  if (s.met === 'aspersion') return pos(s.ax) && pos(s.ay) ? 10000 / (s.ax * s.ay) : null
  return null
}
/** m³ por hora y por hectárea de un sistema por emisores (lámina en mm/h = esto / 10). */
export function m3HoraHa(s: SistemaRiego, c: Cuadro): number | null {
  const e = emisoresHa(s, c)
  return e != null && pos(s.qg) ? (e * s.qg) / 1000 : null
}

export interface CalculoRiego { m3: number; mm: number; m3ha: number; ha: number; det: Record<string, number>; met: MetodoRiego | 'mixto' }
export type ResultadoRiego = { ok: true; r: CalculoRiego } | { ok: false; faltan: { cuadro: string; falta: string[] }[] }

/**
 * Agua de un riego a partir de las horas. `cuadros`: los regados (los de cultivo de la finca, o los elegidos).
 * Goteo, micro y aspersión: cada cuadro recibe sus horas con su sistema (m³ = horas × ha × m³/h/ha).
 * Surco: el caudal entra a la finca durante esas horas y se reparte entre los cuadros por superficie (un mismo caudal = un mismo turno).
 */
export function calcularRiego(cfg: RiegoCfg | undefined, cuadros: Row<Cuadro>[], horas: number): ResultadoRiego {
  const faltan: { cuadro: string; falta: string[] }[] = [], det: Record<string, number> = {}, mets = new Set<MetodoRiego>()
  const surcos = new Map<number, Row<Cuadro>[]>()   // por caudal
  for (const c of cuadros) {
    const s = sistemaDe(cfg, c.id), falta = faltaSistema(s, c.f)
    if (falta.length) { faltan.push({ cuadro: c.id, falta }); continue }
    mets.add(s!.met!)
    if (s!.met === 'surco') { const k = s!.caudal!; surcos.set(k, [...(surcos.get(k) ?? []), c]); continue }
    det[c.id] = horas * (Number(c.f.ha) || 0) * m3HoraHa(s!, c.f)!
  }
  if (faltan.length) return { ok: false, faltan }
  for (const [caudal, cs] of surcos) {
    const total = horas * caudal * 3.6, haG = cs.reduce((a, c) => a + (Number(c.f.ha) || 0), 0)
    for (const c of cs) det[c.id] = haG > 0 ? (total * (Number(c.f.ha) || 0)) / haG : total / cs.length
  }
  const ha = cuadros.reduce((a, c) => a + (Number(c.f.ha) || 0), 0), m3 = Object.values(det).reduce((a, b) => a + b, 0)
  for (const k in det) det[k] = r1(det[k])
  return { ok: true, r: { m3: r1(m3), mm: ha > 0 ? r1(m3 / (ha * 10)) : 0, m3ha: ha > 0 ? r1(m3 / ha) : 0, ha: Math.round(ha * 100) / 100, det, met: mets.size === 1 ? [...mets][0] : 'mixto' } }
}

/** Riego medido o cargado a mano: llega m³ o mm y se saca lo otro con la superficie. */
export function riegoManual(valor: number, unidad: 'm3' | 'mm', ha: number) {
  const m3 = unidad === 'm3' ? valor : valor * ha * 10
  return { m3: r1(m3), mm: ha > 0 ? r1(m3 / (ha * 10)) : unidad === 'mm' ? r1(valor) : 0, m3ha: ha > 0 ? r1(m3 / ha) : 0 }
}

/** Cuadros de cultivo regados: los elegidos, o todos los de la finca si no se eligió ninguno. */
export function cuadrosRegados(r: Pick<Riego, 'cu' | 'cuadros'>, cuadros: Row<Cuadro>[]): Row<Cuadro>[] {
  const deFinca = cuadros.filter((c) => c.f.finca_id === r.cu && !c.f.tipo)
  return r.cuadros?.length ? deFinca.filter((c) => r.cuadros!.includes(c.id)) : deFinca
}

/** m³ que le tocaron a cada cuadro en un riego (para costos y reportes): `det` si se guardó; si no (riegos viejos o a mano), se reparte por superficie. */
export function m3PorCuadro(r: Riego, cuadros: Row<Cuadro>[]): Record<string, number> {
  if (r.det && Object.keys(r.det).length) return { ...r.det }
  const cs = cuadrosRegados(r, cuadros), ha = cs.reduce((a, c) => a + (Number(c.f.ha) || 0), 0), out: Record<string, number> = {}
  for (const c of cs) out[c.id] = r1(ha > 0 ? (r.m3 * (Number(c.f.ha) || 0)) / ha : r.m3 / cs.length)
  return out
}

/** Texto corto del sistema: "Goteo · 2 goteros por planta de 4 L/h". */
export function resumenSistema(s: SistemaRiego | null): string {
  if (!s?.met) return 'Sin configurar'
  const n = (x: number) => x.toLocaleString('es-AR')
  if (s.met === 'surco') return pos(s.caudal) ? `Surco o manto · ${n(s.caudal)} L/s` : 'Surco o manto'
  const q = pos(s.qg) ? ` de ${n(s.qg)} L/h` : ''
  if (s.met === 'goteo') return `Goteo · ${pos(s.gpm) ? `${n(s.gpm)} goteros por metro` : pos(s.gpp) ? `${n(s.gpp)} goteros por planta` : ''}${q}`
  if (s.met === 'micro') return `Microaspersión · ${pos(s.epp) ? `${n(s.epp)} por planta` : ''}${q}`
  return `Aspersión · ${pos(s.ax) && pos(s.ay) ? `${n(s.ax)} × ${n(s.ay)} m` : ''}${q}`
}

/** Valida un sistema antes de guardarlo. null = está bien. */
export function validarSistema(s: SistemaRiego): string | null {
  const fuera = (k: string, v: number | null | undefined, nombre: string) => { if (v == null) return null; const [a, b] = RANGOS[k]; return v >= a && v <= b ? null : `${nombre}: tiene que estar entre ${a.toLocaleString('es-AR')} y ${b.toLocaleString('es-AR')}.` }
  if (!s.met) return 'Elegí cómo se riega.'
  if (s.met === 'surco') return pos(s.caudal) ? fuera('caudal', s.caudal, 'Caudal') : 'Cargá el caudal en litros por segundo.'
  const kq = s.met === 'goteo' ? 'qgoteo' : s.met === 'micro' ? 'qmicro' : 'qaspersion'
  if (!pos(s.qg)) return 'Cargá los litros por hora de cada emisor (viene en la bolsa o el catálogo).'
  return fuera(kq, s.qg, 'Litros por hora') ?? (s.met === 'goteo' ? (pos(s.gpm) ? fuera('gpm', s.gpm, 'Goteros por metro') : pos(s.gpp) ? fuera('gpp', s.gpp, 'Goteros por planta') : 'Cargá cuántos goteros hay por planta o por metro de hilera.')
    : s.met === 'micro' ? (pos(s.epp) ? fuera('epp', s.epp, 'Microaspersores por planta') : 'Cargá cuántos microaspersores hay por planta.')
    : pos(s.ax) && pos(s.ay) ? fuera('ax', s.ax, 'Distancia') ?? fuera('ay', s.ay, 'Distancia') : 'Cargá la distancia entre aspersores (por ejemplo 12 × 12 m).')
}
