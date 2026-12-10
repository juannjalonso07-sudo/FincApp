import type { Row } from './carencia'
import { haTratadas, numero } from './aplicacion'
import { cantidadPorHa } from './costos'
import { haFertilizadas } from './fertilizacion'
import { addDays, isISO } from './dates'
import type { Cuadro, Curacion, Fertilizacion, Fertilizante, Finca, LoteUsado, MovStock, Producto } from './types'

/**
 * Stock de insumos del galpón (agroquímicos y fertilizantes).
 * Entra con las compras (cada compra es un lote, con su vencimiento) y los ajustes; sale solo con lo que se aplica en cada cura y fertilización.
 * Las salidas no se guardan aparte: se calculan con los registros. Así, si se corrige o se anula una cura, el stock se corrige solo,
 * y dos celulares sin señal no pueden descontar dos veces lo mismo.
 */
export type Clase = MovStock['clase']
export type UnidadStock = 'L' | 'kg'
export const CLASES: Record<Clase, string> = { producto: 'Agroquímico', fertilizante: 'Fertilizante' }
/** Días antes del vencimiento en que se avisa. */
export const AVISO_VTO_DIAS = 60

/** En qué se cuenta el stock: litros si la dosis es en L/ha o cc/hl; kilos si es en kg/ha o g/hl. */
export const unidadStock = (u: string): UnidadStock => (u === 'kg/ha' || u === 'g/hl' ? 'kg' : 'L')
/** Clave de un insumo en el mapa de stock (un id de producto y uno de fertilizante no se mezclan). */
export const clave = (clase: Clase, p: string) => `${clase}:${p}`

export interface LoteStock { m: string; l: string; vto?: string; fecha: string; entrado: number; usado: number; saldo: number }
export interface StockInsumo {
  clase: Clase; p: string; u: UnidadStock
  entrado: number; ajustes: number; usado: number; saldo: number
  lotes: LoteStock[]
  /** Aplicaciones que no se pudieron descontar (dosis por hl sin caldo, o sin hectáreas). */
  sinCalcular: number
}
export interface DatosStock {
  movs: Row<MovStock>[]; curas: Row<Curacion>[]; ferts: Row<Fertilizacion>[]
  productos: Record<string, Producto>; fertilizantes: Record<string, Fertilizante>
  fincas: Row<Finca>[]; cuadros: Row<Cuadro>[]
}
export interface Salida { clase: Clase; p: string; fecha: string; cant: number | null; m?: string; reg: string }

const r3 = (x: number) => Math.round(x * 1000) / 1000

/** Cuánto se usó de cada ítem de una cura, sumando todas las fincas (null = no se puede calcular). */
export function consumoCura(c: Curacion, productos: Record<string, Producto>, fincas: Row<Finca>[], cuadros: Row<Cuadro>[]): (number | null)[] {
  return c.items.map((it) => {
    const p = productos[it.p]; if (!p) return null
    let tot = 0
    for (const cu of c.cu) {
      const ha = haTratadas(c, cu, fincas, cuadros), q = cantidadPorHa(it.dosis, p.u, c.caldo)
      if (ha === undefined || q == null) return null
      tot += q * ha
    }
    return r3(tot)
  })
}
/** Cuánto se usó de cada ítem de una fertilización (dosis por ha × ha). */
export function consumoFert(x: Fertilizacion, fincas: Row<Finca>[], cuadros: Row<Cuadro>[]): (number | null)[] {
  return x.items.map((it) => {
    let tot = 0
    for (const cu of x.cu) { const ha = haFertilizadas(x, cu, fincas, cuadros); if (ha === undefined) return null; tot += it.dosis * ha }
    return r3(tot)
  })
}

/** Todas las salidas que salen de las curas y fertilizaciones guardadas. */
export function salidas(d: DatosStock): Salida[] {
  const out: Salida[] = []
  for (const c of d.curas) consumoCura(c.f, d.productos, d.fincas, d.cuadros).forEach((cant, i) => { const it = c.f.items[i]; out.push({ clase: 'producto', p: it.p, fecha: c.f.fecha, cant, m: it.lote?.m, reg: c.id }) })
  for (const x of d.ferts) consumoFert(x.f, d.fincas, d.cuadros).forEach((cant, i) => { const it = x.f.items[i]; out.push({ clase: 'fertilizante', p: it.p, fecha: x.f.fecha, cant, m: it.lote?.m, reg: x.id }) })
  return out
}

/** Orden en que conviene usar los lotes: primero el que vence antes (los sin vencimiento al final), y a igual vencimiento el comprado antes. */
const ordenLotes = (a: LoteStock, b: LoteStock) => (a.vto ?? '9999') < (b.vto ?? '9999') ? -1 : (a.vto ?? '9999') > (b.vto ?? '9999') ? 1 : a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.m < b.m ? -1 : 1

/**
 * Stock de cada insumo que tiene al menos un movimiento cargado (los que nunca se compraron por la app no aparecen: no se le reclama nada a quien no lleva stock).
 * Saldo = compras + ajustes − lo aplicado. Las salidas van al lote guardado en la cura; las viejas, sin lote, al lote que vence primero.
 */
export function calcularStock(d: DatosStock): Map<string, StockInsumo> {
  const st = new Map<string, StockInsumo>()
  const unidad = (clase: Clase, p: string): UnidadStock => clase === 'producto' ? unidadStock(d.productos[p]?.u ?? 'L/ha') : (d.fertilizantes[p]?.u === 'L/ha' ? 'L' : 'kg')
  const de = (clase: Clase, p: string) => { const k = clave(clase, p); let s = st.get(k); if (!s) st.set(k, s = { clase, p, u: unidad(clase, p), entrado: 0, ajustes: 0, usado: 0, saldo: 0, lotes: [], sinCalcular: 0 }); return s }
  const movs = [...d.movs].sort((a, b) => (a.f.fecha < b.f.fecha ? -1 : a.f.fecha > b.f.fecha ? 1 : a.id < b.id ? -1 : 1))
  for (const m of movs) {
    const s = de(m.f.clase, m.f.p), cant = Number(m.f.cant) || 0
    if (m.f.tipo === 'compra') { s.entrado += cant; s.lotes.push({ m: m.id, l: m.f.lote?.trim() || 'Sin lote', ...(m.f.vto ? { vto: m.f.vto } : {}), fecha: m.f.fecha, entrado: cant, usado: 0, saldo: cant }) }
    else { s.ajustes += cant; const l = m.f.m && s.lotes.find((x) => x.m === m.f.m); if (l) { l.entrado += cant; l.saldo += cant } }
  }
  const sal = salidas(d).filter((x) => st.has(clave(x.clase, x.p))).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0))
  for (const x of sal) {
    const s = st.get(clave(x.clase, x.p))!
    if (x.cant == null) { s.sinCalcular++; continue }
    s.usado += x.cant
    const fijo = x.m && s.lotes.find((l) => l.m === x.m)
    if (fijo) { fijo.usado += x.cant; fijo.saldo -= x.cant; continue }
    // Sin lote guardado: se descuenta de los lotes comprados hasta esa fecha, el que vence primero.
    let resta = x.cant
    for (const l of [...s.lotes].filter((l) => l.fecha <= x.fecha && l.saldo > 0).sort(ordenLotes)) {
      if (resta <= 0) break
      const q = Math.min(resta, l.saldo); l.usado += q; l.saldo -= q; resta -= q
    }
  }
  for (const s of st.values()) {
    s.entrado = r3(s.entrado); s.ajustes = r3(s.ajustes); s.usado = r3(s.usado); s.saldo = r3(s.entrado + s.ajustes - s.usado)
    for (const l of s.lotes) { l.entrado = r3(l.entrado); l.usado = r3(l.usado); l.saldo = r3(l.saldo) }
    s.lotes.sort(ordenLotes)
  }
  return st
}

/** Lote que se propone para una aplicación del `fecha`: el que vence primero entre los que tienen saldo y no estaban vencidos ese día.
 *  Si solo quedan vencidos, se propone igual (y se avisa). undefined = no hay stock cargado de ese insumo. */
export function loteSugerido(s: StockInsumo | undefined, fecha: string): LoteUsado | undefined {
  if (!s) return undefined
  const conSaldo = s.lotes.filter((l) => l.saldo > 0 && l.fecha <= fecha)
  const l = conSaldo.find((l) => !vencido(l.vto, fecha)) ?? conSaldo[0]
  return l ? { m: l.m, l: l.l, ...(l.vto ? { vto: l.vto } : {}) } : undefined
}
export const vencido = (vto: string | undefined, fecha: string) => !!vto && vto < fecha

/** Le pone el lote a los ítems nuevos que no lo tienen (los que ya estaban guardados conservan el suyo, o ninguno). */
export function conLotes<T extends { p: string; lote?: LoteUsado }>(items: T[], clase: Clase, st: Map<string, StockInsumo>, fecha: string, esNuevo: (it: T, i: number) => boolean): T[] {
  return items.map((it, i) => { if (it.lote || !esNuevo(it, i)) return it; const l = loteSugerido(st.get(clave(clase, it.p)), fecha); return l ? { ...it, lote: l } : it })
}

/** "Lote A123 · vence 3 mar 2027" */
export function loteTexto(l: Pick<LoteUsado, 'l' | 'vto'>, fmt: (s: string) => string): string {
  return `Lote ${l.l}${l.vto ? ` · vence ${fmt(l.vto)}` : ''}`
}

/** Cómo quedaría el saldo de cada insumo si se guarda esta aplicación (para avisar si queda en negativo). Solo los que llevan stock. */
export function saldoTras(st: Map<string, StockInsumo>, clase: Clase, items: { p: string }[], consumo: (number | null)[], antes?: { p: string }[], consumoAntes?: (number | null)[]): { p: string; saldo: number; u: UnidadStock }[] {
  const delta = new Map<string, number>()
  items.forEach((it, i) => { const q = consumo[i]; if (q != null) delta.set(it.p, (delta.get(it.p) ?? 0) + q) })
  antes?.forEach((it, i) => { const q = consumoAntes?.[i]; if (q != null) delta.set(it.p, (delta.get(it.p) ?? 0) - q) })   // al corregir, lo de la versión vieja ya estaba descontado
  const out: { p: string; saldo: number; u: UnidadStock }[] = []
  for (const [p, q] of delta) { const s = st.get(clave(clase, p)); if (s) out.push({ p, saldo: r3(s.saldo - q), u: s.u }) }
  return out
}

export interface Alerta { tipo: 'negativo' | 'vencido' | 'por_vencer'; clase: Clase; p: string; l?: string; vto?: string; saldo: number; u: UnidadStock }
/** Lo que hay que mirar en el galpón: saldo negativo (falta cargar una compra), lotes vencidos con saldo, lotes que vencen pronto. */
export function alertas(st: Map<string, StockInsumo>, hoy: string): Alerta[] {
  const out: Alerta[] = []
  for (const s of st.values()) {
    if (s.saldo < 0) out.push({ tipo: 'negativo', clase: s.clase, p: s.p, saldo: s.saldo, u: s.u })
    for (const l of s.lotes) {
      if (!(l.saldo > 0) || !l.vto) continue
      if (vencido(l.vto, hoy)) out.push({ tipo: 'vencido', clase: s.clase, p: s.p, l: l.l, vto: l.vto, saldo: l.saldo, u: s.u })
      else if (l.vto <= addDays(hoy, AVISO_VTO_DIAS)) out.push({ tipo: 'por_vencer', clase: s.clase, p: s.p, l: l.l, vto: l.vto, saldo: l.saldo, u: s.u })
    }
  }
  return out
}

export interface FormMov { tipo: 'compra' | 'ajuste'; clase: Clase; p: string; fecha: string; cant: string; lote: string; vto: string; m: string; prov: string; doc: string; nota: string }
export const formMovVacio = (fecha: string, clase: Clase = 'producto'): FormMov => ({ tipo: 'compra', clase, p: '', fecha, cant: '', lote: '', vto: '', m: '', prov: '', doc: '', nota: '' })

/** Del formulario al movimiento a guardar, o el error para mostrar. `correccion`: se mandan vacíos los campos borrados (un patch no puede sacar un campo). */
export function movDeForm(f: FormMov, hoy: string, correccion = false): { ok: MovStock } | { error: string } {
  if (!f.p) return { error: f.clase === 'producto' ? 'Elegí el agroquímico.' : 'Elegí el fertilizante.' }
  if (!isISO(f.fecha)) return { error: 'Elegí la fecha.' }
  if (f.fecha > hoy) return { error: 'La fecha no puede ser futura.' }
  const cant = numero(f.cant)
  if (f.tipo === 'compra' && (cant === undefined || cant <= 0)) return { error: 'Escribí cuánto compraste (un número mayor que 0).' }
  if (f.tipo === 'ajuste' && (cant === undefined || cant === 0)) return { error: 'Escribí la diferencia: positiva si sobra, negativa si falta.' }
  if (Math.abs(cant!) > 1_000_000) return { error: 'Revisá la cantidad: es demasiado grande.' }
  if (f.vto && !isISO(f.vto)) return { error: 'Revisá la fecha de vencimiento.' }
  const t = (s: string) => s.trim().replace(/\s+/g, ' ')
  const vacios = correccion ? { lote: '', vto: '', m: '', prov: '', doc: '', nota: '' } : {}
  return { ok: { ...vacios, fecha: f.fecha, tipo: f.tipo, clase: f.clase, p: f.p, cant: r3(cant!),
    ...(f.tipo === 'compra' && t(f.lote) ? { lote: t(f.lote) } : {}), ...(f.tipo === 'compra' && f.vto ? { vto: f.vto } : {}), ...(f.tipo === 'ajuste' && f.m ? { m: f.m } : {}),
    ...(f.tipo === 'compra' && t(f.prov) ? { prov: t(f.prov) } : {}), ...(f.tipo === 'compra' && t(f.doc) ? { doc: t(f.doc) } : {}), ...(t(f.nota) ? { nota: t(f.nota) } : {}) } }
}
export const formDeMov = (m: MovStock): FormMov => ({ tipo: m.tipo, clase: m.clase, p: m.p, fecha: m.fecha, cant: String(m.cant).replace('.', ','), lote: m.lote ?? '', vto: m.vto ?? '', m: m.m ?? '', prov: m.prov ?? '', doc: m.doc ?? '', nota: m.nota ?? '' })

/** Ajuste para que el saldo quede igual a lo que se contó en el galpón (0 = no hace falta ajustar). */
export const ajusteParaContar = (s: Pick<StockInsumo, 'saldo'>, contado: number) => r3(contado - s.saldo)

/** "12,5 L" */
export const cantTexto = (x: number, u: UnidadStock) => `${x.toLocaleString('es-AR', { maximumFractionDigits: 2 })} ${u}`
