import type { Row } from './carencia'
import { cuadrosDeCura } from './carencia'
import { cuadrosDeFert } from './fertilizacion'
import { temporada } from './dates'
import type { CatGasto, Cosecha, Cuadrilla, Cuadro, Curacion, Entrega, Fertilizacion, Fertilizante, Finca, Gasto, Moneda, Producto, Riego, Servicio, ServicioOk } from './types'
import type { RiegoCfg } from './riego'
import { estadoDe, montoDe, montoReconocido } from './servicios'

/** Rubros de costo. Agroquímicos, fertilizantes, mano de obra de cosecha y riego también se calculan solos con lo que ya está cargado. */
export const CATS: Record<CatGasto, string> = {
  agroquimicos: 'Agroquímicos', fertilizantes: 'Fertilizantes', mano_obra: 'Mano de obra', terceros: 'Labores de terceros', riego: 'Riego y agua', combustible: 'Combustible',
  maquinaria: 'Maquinaria y reparaciones', flete: 'Fletes', servicios: 'Asesoramiento y servicios', impuestos: 'Impuestos y tasas', otros: 'Otros',
}
/** Rubros que se calculan solos y no se cargan a mano como gasto (las labores de terceros se cargan en Cuadrillas, con su aprobación). */
export const CATS_A_MANO = (Object.keys(CATS) as CatGasto[]).filter((k) => k !== 'terceros')
export const MONEDAS: Moneda[] = ['ARS', 'USD']

/** Plata en una o dos monedas: nunca se suman pesos con dólares sin una cotización. */
export type Monto = Partial<Record<Moneda, number>>
const sumar = (a: Monto, m: Moneda, v: number) => { if (v) a[m] = (a[m] ?? 0) + v }
const juntar = (a: Monto, b: Monto) => { for (const m of MONEDAS) if (b[m]) sumar(a, m, b[m]!) }
export const restar = (a: Monto, b: Monto): Monto => { const r: Monto = {}; for (const m of MONEDAS) if (a[m] || b[m]) r[m] = (a[m] ?? 0) - (b[m] ?? 0); return r }
export const vacio = (a: Monto) => !MONEDAS.some((m) => a[m])
/** Todo pasado a pesos con la cotización del dólar, o null si hay dólares y no hay cotización. */
export const enPesos = (a: Monto, tc?: number | null): number | null => (a.USD && !(tc && tc > 0) ? null : (a.ARS ?? 0) + (a.USD ?? 0) * (tc ?? 0))
const r2 = (a: Monto): Monto => { const o: Monto = {}; for (const m of MONEDAS) if (a[m] != null) o[m] = Math.round(a[m]! * 100) / 100; return o }

export interface Datos {
  fincas: Row<Finca>[]; cuadros: Row<Cuadro>[]
  curas: Row<Curacion>[]; productos: Record<string, Producto>
  ferts: Row<Fertilizacion>[]; fertilizantes: Record<string, Fertilizante>
  cosechas: Row<Cosecha>[]; cuadrillas: Row<Cuadrilla>[]
  riegos: Row<Riego>[]; riegoCfg: Row<RiegoCfg>[]
  entregas: Row<Entrega>[]; gastos: Row<Gasto>[]
  /** Labores de terceros y su aprobación (por id de la labor). Opcionales para no romper llamadas viejas. */
  servicios?: Row<Servicio>[]; serviciosOk?: Map<string, ServicioOk>
}

export interface ResCuadro { id: string; finca_id: string; ha: number; kg: number; bins: number; costos: Partial<Record<CatGasto, Monto>>; costo: Monto; ingreso: Monto; resultado: Monto }
export interface ResFinca extends Omit<ResCuadro, 'finca_id'> {
  cobrado: Monto; aCobrar: Monto
  /** Costos que no se pudieron repartir porque la finca no tiene cuadros (o ninguno tiene hectáreas). */
  sinRepartir: Monto
  cuadros: ResCuadro[]
}
/** Lo que falta cargar para que el número sea completo. */
export interface Faltantes {
  productos: string[]; fertilizantes: string[]   // ids sin precio que se usaron en la temporada
  dosisSinCaldo: number                          // ítems en cc/hl o g/hl en curas sin volumen de caldo
  riegoSinCosto: string[]                        // fincas con riegos y sin costo por m³
  cosechasSinTarifa: number                      // cosechas con cuadrilla sin pago por bin
  entregasSinPrecio: number; kgSinPrecio: number
  serviciosPorAprobar: number; montoPorAprobar: Monto   // labores de terceros sin aprobar (no cuentan hasta que el Dueño las aprueba)
  serviciosSinTarifa: number
}
export interface Resultado { temporada: string; fincas: ResFinca[]; costo: Monto; ingreso: Monto; cobrado: Monto; aCobrar: Monto; resultado: Monto; ha: number; kg: number; bins: number; porCat: Partial<Record<CatGasto, Monto>>; faltan: Faltantes
  /** Labores de terceros aprobadas que falta pagar, y las ya pagadas. */
  tercerosAPagar: Monto; tercerosPagado: Monto }

/** Cantidad por hectárea en la unidad del precio (L o kg). cc/hl y g/hl necesitan el caldo (L/ha): por hl → por ha. null = no se puede. */
export function cantidadPorHa(dosis: number, u: string, caldo?: number | null): number | null {
  if (!(dosis > 0)) return 0
  if (u === 'L/ha' || u === 'kg/ha') return dosis
  if (u === 'cc/hl' || u === 'g/hl') return caldo && caldo > 0 ? (dosis / 1000) * (caldo / 100) : null
  return null
}

/** Temporadas (julio–junio) que tienen algo cargado, de la más nueva a la más vieja, siempre con la actual. */
export function temporadasCon(d: Pick<Datos, 'curas' | 'ferts' | 'cosechas' | 'riegos' | 'entregas' | 'gastos' | 'servicios'>, hoy: string): string[] {
  const s = new Set([temporada(hoy)])
  for (const xs of [d.curas, d.ferts, d.cosechas, d.riegos, d.entregas, d.gastos, d.servicios ?? []] as Row<{ fecha: string }>[][]) for (const x of xs) if (x.f.fecha) s.add(temporada(x.f.fecha))
  return [...s].sort().reverse()
}

/**
 * Costos, ingresos y resultado de una temporada, por finca y por cuadro.
 * - Agroquímicos y fertilizantes: dosis por ha × hectáreas tratadas × precio del producto (el precio de hoy).
 * - Mano de obra de cosecha: bines × pago por bin de la cuadrilla, a los cuadros cosechados.
 * - Riego: m³ × costo por m³ de la finca, repartido por hectárea.
 * - Labores de terceros: solo las aprobadas o pagadas, por lo aprobado, a los cuadros de la labor (o toda la finca) por hectárea.
 * - Gastos cargados a mano: a los cuadros elegidos o a toda la finca, por hectárea.
 * - Ingresos: kg entregados × precio, repartidos entre los cuadros según los kilos cosechados en cada uno.
 */
export function costosTemporada(d: Datos, temp: string): Resultado {
  const en = <T extends { fecha: string }>(xs: Row<T>[]) => xs.filter((x) => x.f.fecha && temporada(x.f.fecha) === temp)
  const faltan: Faltantes = { productos: [], fertilizantes: [], dosisSinCaldo: 0, riegoSinCosto: [], cosechasSinTarifa: 0, entregasSinPrecio: 0, kgSinPrecio: 0, serviciosPorAprobar: 0, montoPorAprobar: {}, serviciosSinTarifa: 0 }
  const aPagar: Monto = {}, pagado: Monto = {}
  const fin = new Map<string, ResFinca>()
  for (const f of d.fincas) fin.set(f.id, { id: f.id, ha: 0, kg: 0, bins: 0, costos: {}, costo: {}, ingreso: {}, resultado: {}, cobrado: {}, aCobrar: {}, sinRepartir: {}, cuadros: [] })
  const qs = new Map<string, ResCuadro>()
  for (const c of d.cuadros) {
    if (c.f.tipo) continue
    const F = fin.get(c.f.finca_id); if (!F) continue
    const q: ResCuadro = { id: c.id, finca_id: c.f.finca_id, ha: Number(c.f.ha) || 0, kg: 0, bins: 0, costos: {}, costo: {}, ingreso: {}, resultado: {} }
    qs.set(c.id, q); F.cuadros.push(q); F.ha += q.ha
  }
  const haFinca = (F: ResFinca) => F.ha > 0 ? F.ha : (Number(d.fincas.find((x) => x.id === F.id)?.f.ha) || 0)
  const cargar = (q: ResCuadro, cat: CatGasto, m: Moneda, v: number) => { const c = (q.costos[cat] ??= {}); sumar(c, m, v); sumar(q.costo, m, v) }
  const cargarFinca = (F: ResFinca, cat: CatGasto, m: Moneda, v: number) => { const c = (F.costos[cat] ??= {}); sumar(c, m, v); sumar(F.costo, m, v) }
  /** Cuadros destino: los elegidos (que existan en esa finca) o todos. */
  const destino = (F: ResFinca, sel: string[] | null | undefined) => { const ids = sel?.length ? sel.map((id) => qs.get(id)).filter((q): q is ResCuadro => !!q && q.finca_id === F.id) : []; return ids.length ? ids : F.cuadros }
  /** Reparte un monto total por hectárea (o en partes iguales si no hay hectáreas). Sin cuadros queda en la finca sin repartir. */
  function repartir(fincaId: string, sel: string[] | null | undefined, cat: CatGasto, m: Moneda, total: number) {
    const F = fin.get(fincaId); if (!F || !total) return
    cargarFinca(F, cat, m, total)
    const qs2 = destino(F, sel); if (!qs2.length) { sumar(F.sinRepartir, m, total); return }
    const ha = qs2.reduce((s, q) => s + q.ha, 0)
    for (const q of qs2) cargar(q, cat, m, total * (ha > 0 ? q.ha / ha : 1 / qs2.length))
  }
  /** Un costo por hectárea aplicado sobre los cuadros tratados (o la finca entera). */
  function porHa(fincaId: string, sel: string[] | null, cat: CatGasto, m: Moneda, porHa: number) {
    const F = fin.get(fincaId); if (!F || !porHa) return
    const qs2 = destino(F, sel), ha = qs2.reduce((s, q) => s + q.ha, 0)
    if (ha > 0) { for (const q of qs2) { cargar(q, cat, m, porHa * q.ha); cargarFinca(F, cat, m, porHa * q.ha) } return }
    const h = haFinca(F); if (h > 0) { cargarFinca(F, cat, m, porHa * h); sumar(F.sinRepartir, m, porHa * h) }
  }
  const sinPrecioP = new Set<string>(), sinPrecioF = new Set<string>()

  for (const c of en(d.curas)) for (const fincaId of c.f.cu) {
    const sel = cuadrosDeCura(c.f, fincaId)
    for (const it of c.f.items) {
      const p = d.productos[it.p]; if (!p) continue
      if (!(p.pr && p.pr > 0)) { sinPrecioP.add(it.p); continue }
      const cant = cantidadPorHa(it.dosis, p.u, c.f.caldo); if (cant == null) { faltan.dosisSinCaldo++; continue }
      porHa(fincaId, sel, 'agroquimicos', p.prm ?? 'ARS', cant * p.pr)
    }
  }
  for (const x of en(d.ferts)) for (const fincaId of x.f.cu) {
    const sel = cuadrosDeFert(x.f, fincaId)
    for (const it of x.f.items) {
      const p = d.fertilizantes[it.p]; if (!p) continue
      if (!(p.pr && p.pr > 0)) { sinPrecioF.add(it.p); continue }
      porHa(fincaId, sel, 'fertilizantes', p.prm ?? 'ARS', it.dosis * p.pr)   // el precio va en la misma unidad que la dosis (kg o L)
    }
  }
  const tarifa = new Map(d.cuadrillas.map((q) => [q.id, q.f.tarifa]))
  const cos = en(d.cosechas)
  for (const c of cos) {
    const kg = c.f.n * c.f.kgBin, F = fin.get(c.f.cu); if (!F) continue
    F.kg += kg; F.bins += c.f.n
    const qs2 = destino(F, c.f.cuadros), ha = qs2.reduce((s, q) => s + q.ha, 0)
    for (const q of qs2) { const p = ha > 0 ? q.ha / ha : 1 / qs2.length; q.kg += kg * p; q.bins += c.f.n * p }
    if (c.f.cuadrilla) { const t = tarifa.get(c.f.cuadrilla); if (t && t > 0) repartir(c.f.cu, c.f.cuadros, 'mano_obra', 'ARS', c.f.n * t); else faltan.cosechasSinTarifa++ }
  }
  const cfg = new Map(d.riegoCfg.map((r) => [r.f.finca_id, r.f]))
  for (const r of en(d.riegos)) {
    const k = cfg.get(r.f.cu)
    if (!(k?.costoM3 && k.costoM3 > 0)) { if (r.f.m3 > 0 && !faltan.riegoSinCosto.includes(r.f.cu)) faltan.riegoSinCosto.push(r.f.cu); continue }
    const m: Moneda = k.m3m ?? 'ARS', x = r.f as Riego & { cuadros?: string[]; det?: Record<string, number> }   // cuadros y det: riego por cuadro (opcionales)
    const F = fin.get(r.f.cu), det = x.det && F ? Object.entries(x.det).filter(([id, v]) => qs.get(id)?.finca_id === F.id && v > 0) : []
    if (F && det.length) { for (const [id, v] of det) { cargar(qs.get(id)!, 'riego', m, v * k.costoM3); cargarFinca(F, 'riego', m, v * k.costoM3) } }
    else repartir(r.f.cu, x.cuadros, 'riego', m, r.f.m3 * k.costoM3)
  }
  for (const x of en(d.servicios ?? [])) {
    const ok = d.serviciosOk?.get(x.id), v = montoReconocido(x.f, ok)
    if (v == null) {
      const e = estadoDe(x.f, ok); if (e === 'rechazada') continue
      faltan.serviciosPorAprobar++; const m = montoDe(x.f); if (m == null) faltan.serviciosSinTarifa++; else sumar(faltan.montoPorAprobar, x.f.moneda, m)
      continue
    }
    const m: Moneda = ok!.moneda === 'USD' ? 'USD' : 'ARS'
    sumar(ok!.estado === 'pagado' ? pagado : aPagar, m, v)
    repartir(x.f.cu, x.f.cuadros, 'terceros', m, v)
  }
  for (const g of en(d.gastos)) if (g.f.monto > 0) repartir(g.f.cu, g.f.cuadros, g.f.cat in CATS ? g.f.cat : 'otros', g.f.moneda === 'USD' ? 'USD' : 'ARS', g.f.monto)

  for (const e of en(d.entregas)) {
    const F = fin.get(e.f.cu); if (!F) continue
    if (!(e.f.precio && e.f.precio > 0)) { faltan.entregasSinPrecio++; faltan.kgSinPrecio += e.f.kg; continue }
    const v = e.f.kg * e.f.precio, m: Moneda = e.f.moneda === 'USD' ? 'USD' : 'ARS'
    sumar(F.ingreso, m, v); sumar(e.f.estado === 'liquidada' ? F.cobrado : F.aCobrar, m, v)
    const qs2 = F.cuadros, kg = qs2.reduce((s, q) => s + q.kg, 0), ha = qs2.reduce((s, q) => s + q.ha, 0)
    for (const q of qs2) sumar(q.ingreso, m, v * (kg > 0 ? q.kg / kg : ha > 0 ? q.ha / ha : 1 / qs2.length))
  }

  faltan.productos = [...sinPrecioP]; faltan.fertilizantes = [...sinPrecioF]
  const tot: Resultado = { temporada: temp, fincas: [], costo: {}, ingreso: {}, cobrado: {}, aCobrar: {}, resultado: {}, ha: 0, kg: 0, bins: 0, porCat: {}, faltan, tercerosAPagar: r2(aPagar), tercerosPagado: r2(pagado) }
  for (const F of fin.values()) {
    for (const q of F.cuadros) { q.resultado = r2(restar(q.ingreso, q.costo)); q.costo = r2(q.costo); q.ingreso = r2(q.ingreso); q.kg = Math.round(q.kg); q.bins = Math.round(q.bins * 10) / 10 }
    F.resultado = r2(restar(F.ingreso, F.costo))
    juntar(tot.costo, F.costo); juntar(tot.ingreso, F.ingreso); juntar(tot.cobrado, F.cobrado); juntar(tot.aCobrar, F.aCobrar)
    for (const [k, v] of Object.entries(F.costos) as [CatGasto, Monto][]) juntar((tot.porCat[k] ??= {}), v)
    tot.ha += haFinca(F); tot.kg += F.kg; tot.bins += F.bins
    F.costo = r2(F.costo); F.ingreso = r2(F.ingreso)
    tot.fincas.push(F)
  }
  tot.resultado = r2(restar(tot.ingreso, tot.costo))
  return tot
}

/** Por hectárea y por kilo (null si no hay hectáreas o kilos). */
export const porUnidad = (a: Monto, n: number): Monto | null => { if (!(n > 0)) return null; const o: Monto = {}; for (const m of MONEDAS) if (a[m] != null) o[m] = a[m]! / n; return o }

/** Una temporada para comparar: lo de toda la empresa, una finca o un cuadro. */
export interface PuntoTemp { temporada: string; ha: number; kg: number; bins: number; costo: Monto; ingreso: Monto; porCat: Partial<Record<CatGasto, Monto>> }
/**
 * Costos, ingresos y cosecha de varias temporadas, de la más vieja a la más nueva, para graficar por hectárea.
 * Sin finca: todo junto. Con finca y sin cuadro: la finca (si no tiene cuadros con ha, usa las ha de la finca). Con cuadro: ese cuadro.
 * Las hectáreas son las de hoy: si el cuadro cambió de superficie, el por ha de temporadas viejas usa la superficie actual.
 */
export function historicoTemporadas(d: Datos, temps: string[], sel: { finca?: string | null; cuadro?: string | null } = {}): PuntoTemp[] {
  return [...temps].sort().map((t) => {
    const r = costosTemporada(d, t)
    if (!sel.finca) return { temporada: t, ha: r.ha, kg: r.kg, bins: r.bins, costo: r.costo, ingreso: r.ingreso, porCat: r.porCat }
    const F = r.fincas.find((x) => x.id === sel.finca)
    if (!F) return { temporada: t, ha: 0, kg: 0, bins: 0, costo: {}, ingreso: {}, porCat: {} }
    if (sel.cuadro) { const q = F.cuadros.find((x) => x.id === sel.cuadro); return q ? { temporada: t, ha: q.ha, kg: q.kg, bins: q.bins, costo: q.costo, ingreso: q.ingreso, porCat: q.costos } : { temporada: t, ha: 0, kg: 0, bins: 0, costo: {}, ingreso: {}, porCat: {} } }
    return { temporada: t, ha: F.ha > 0 ? F.ha : (Number(d.fincas.find((x) => x.id === F.id)?.f.ha) || 0), kg: F.kg, bins: F.bins, costo: F.costo, ingreso: F.ingreso, porCat: F.costos }
  })
}
/** Un monto en una sola moneda: en pesos (los dólares × cotización) o en dólares (los pesos ÷ cotización). null si hace falta la cotización y no está. */
export function enMoneda(a: Monto, m: Moneda, tc?: number | null): number | null {
  const ok = !!(tc && tc > 0)
  if (m === 'ARS') return a.USD && !ok ? null : (a.ARS ?? 0) + (a.USD ?? 0) * (ok ? tc! : 0)
  return a.ARS && !ok ? null : (a.USD ?? 0) + (a.ARS ?? 0) / (ok ? tc! : 1)
}

export interface FormGasto { cu: string; cuadros: string[]; fecha: string; cat: CatGasto | ''; desc: string; monto: string; moneda: Moneda; nota: string }
/** Del formulario al gasto guardado, o el error para mostrar. */
export function gastoDeForm(f: FormGasto, hoy: string): { ok: Gasto } | { error: string } {
  if (!f.cu) return { error: 'Elegí la finca.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha) || f.fecha > hoy) return { error: 'Revisá la fecha: no puede ser futura.' }
  if (!f.cat) return { error: 'Elegí en qué fue el gasto.' }
  const desc = f.desc.trim().replace(/\s+/g, ' ')
  if (desc.length < 2) return { error: 'Escribí qué fue (por ejemplo “Gasoil tractor” o “Poda, 4 jornales”).' }
  const monto = Number(f.monto.trim().replace(/\$|\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'))
  if (!(monto > 0) || monto > 1e12) return { error: 'El monto tiene que ser un número mayor que 0.' }
  const nota = f.nota.trim()
  return { ok: { fecha: f.fecha, cu: f.cu, cuadros: f.cuadros, cat: f.cat, desc, monto, moneda: f.moneda, ...(nota ? { nota } : {}) } }
}

/** "$ 1.234.567" o "US$ 1.200"; con dos monedas, "$ 1.000 + US$ 50". */
export function fmtMonto(a: Monto | null | undefined, vacioTxt = '—'): string {
  if (!a || vacio(a)) return vacioTxt
  return MONEDAS.filter((m) => a[m]).map((m) => fmtPlata(a[m]!, m)).join(' + ')
}
export const fmtPlata = (v: number, m: Moneda) => `${v < 0 ? '−' : ''}${m === 'USD' ? 'US$' : '$'}\u00a0${Math.abs(v).toLocaleString('es-AR', { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 })}`
