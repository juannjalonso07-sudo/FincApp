import { addDays, diffDays } from './dates'
import type { Curacion, Dest, ItemCura, Producto } from './types'
import { fotoValida } from '../lib/foto'

export interface Row<T> { id: string; f: T }

/** Días de espera de un producto según el destino. Exportación usa el mayor entre ambos valores. */
export const diasCarencia = (p: Pick<Producto, 'c' | 'e'>, dest: Dest) => (dest === 'exportacion' ? Math.max(p.c, p.e) : p.c)

export interface Libre { fecha: string; producto: string; aplicada: string; dias: number }

/** Cuadros donde se aplicó una cura en esa finca; `null` = la finca entera (o una cura vieja, que se guardaba por finca). */
export function cuadrosDeCura(c: Curacion, fincaId: string): string[] | null {
  const sel = c.cuadros?.[fincaId]
  return sel && sel.length ? sel : null
}

/** ¿La cura alcanza a esos cuadros de la finca? Sin `cuadros` se pregunta por la finca en general: cualquier cura en ella cuenta. */
export function curaAlcanza(c: Curacion, fincaId: string, cuadros?: string[]): boolean {
  if (!c.cu.includes(fincaId)) return false
  const sel = cuadrosDeCura(c, fincaId)
  if (!sel || !cuadros || !cuadros.length) return true
  return cuadros.some((q) => sel.includes(q))
}

/** Fecha en que la finca (o esos cuadros, si se indican) queda libre: la carencia más larga entre todo lo aplicado (hasta `upto`, si se indica). */
export function libreDe(fincaId: string, dest: Dest, curas: Row<Curacion>[], prods: Record<string, Producto>, upto?: string, cuadros?: string[]): Libre | null {
  let L: Libre | null = null
  for (const r of curas) {
    if (!curaAlcanza(r.f, fincaId, cuadros) || (upto && r.f.fecha > upto)) continue
    for (const it of r.f.items) {
      const p = it.car ?? prods[it.p]; if (!p) continue
      const d = diasCarencia(p, dest), f = addDays(r.f.fecha, d)
      if (!L || f > L.fecha) L = { fecha: f, producto: p.n, aplicada: r.f.fecha, dias: d }
    }
  }
  return L
}

export interface Estado { libre: boolean; faltan: number; L: Libre | null; progreso: number }
/** Estado para mostrar: ¿se puede cosechar hoy? ¿cuántos días faltan? ¿cuánto de la espera ya pasó (0–100)? */
export function estadoFinca(L: Libre | null, hoy: string): Estado {
  if (!L) return { libre: true, faltan: 0, L, progreso: 100 }
  const faltan = diffDays(hoy, L.fecha)
  if (faltan <= 0) return { libre: true, faltan: 0, L, progreso: 100 }
  const total = Math.max(1, L.dias), pasados = total - faltan
  return { libre: false, faltan, L, progreso: Math.max(4, Math.min(99, Math.round((100 * pasados) / total))) }
}

/** ¿Se puede cosechar esa fecha? Considera solo curas hechas hasta esa fecha y, si se indican, solo las que alcanzan esos cuadros. */
export function chequeoCosecha(fincaId: string, dest: Dest, fecha: string, curas: Row<Curacion>[], prods: Record<string, Producto>, cuadros?: string[]) {
  const L = libreDe(fincaId, dest, curas, prods, fecha, cuadros)
  return { dentro: !!L && L.fecha > fecha, L }
}

/** Cuántos cuadros de la finca siguen en carencia hoy. Sirve para decir "3 de 8 cuadros en carencia" en vez de bloquear la finca entera. */
export function cuadrosEnCarencia(fincaId: string, dest: Dest, cuadroIds: string[], curas: Row<Curacion>[], prods: Record<string, Producto>, hoy: string): string[] {
  return cuadroIds.filter((q) => { const L = libreDe(fincaId, dest, curas, prods, undefined, [q]); return !!L && L.fecha > hoy })
}

/** Ítem de cura tal como se edita en pantalla: la dosis es texto (puede venir con coma). */
export interface ItemEnEdicion { p: string; dosis: string; plaga: string; car?: ItemCura['car']; lote?: ItemCura['lote'] }

/** Arma los ítems a guardar. Un ítem que ya estaba en la cura conserva su copia de carencia (`car`, la de la etiqueta al aplicar);
 *  uno nuevo, o uno al que se le cambió el producto, la toma del producto como está ahora. */
export function itemsDeCura(items: ItemEnEdicion[], prods: Record<string, Producto>): ItemCura[] {
  return items.map((i) => {
    const p = prods[i.p], car = i.car ?? (p ? { n: p.n, c: p.c, e: p.e } : undefined)
    return { p: i.p, dosis: Number(i.dosis.replace(',', '.')), ...(i.plaga.trim() ? { plaga: i.plaga.trim() } : {}), ...(car ? { car } : {}), ...(i.lote ? { lote: i.lote } : {}) }
  })
}

/** Curas para simular la carencia con una cura nueva o corregida. Si se corrige una (`editId`), se saca su versión vieja para que no cuente dos veces. */
export function curasConSimulada(curas: Row<Curacion>[], sim: Curacion, editId?: string | null): Row<Curacion>[] {
  return [...curas.filter((c) => c.id !== editId), { id: editId ?? 'simulada', f: sim }]
}

export { nroCuadro } from './cuadros'

/** Valida el producto antes de guardarlo. */
export function validarProducto(p: Partial<Producto>): string | null {
  if (!p.n || p.n.trim().length < 2) return 'Escribí el nombre del producto.'
  for (const [k, lbl] of [['c', 'mercado interno'], ['e', 'exportación']] as const) {
    const v = p[k]; if (v == null || !Number.isInteger(v) || v < 0 || v > 365) return `La carencia para ${lbl} debe ser un número de días entre 0 y 365. Mirá la etiqueta del producto.`
  }
  if (p.d == null || !(p.d > 0)) return 'Indicá la dosis por hectárea (mayor que 0).'
  if (p.plaga != null && p.plaga.length > 80) return 'El nombre de la plaga es demasiado largo.'
  if (p.foto != null && !fotoValida(p.foto)) return 'La foto no se pudo guardar. Probá sacarla de nuevo o elegí otra.'
  return null
}
