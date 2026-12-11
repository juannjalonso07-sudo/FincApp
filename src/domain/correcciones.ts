import { climaTexto } from './aplicacion'
import { fmtDate } from './dates'
import type { ClimaCura, ItemCura } from './types'

/**
 * Historial de cambios de una cura o una cosecha, como lo guarda el servidor (tabla record_history,
 * la escribe un trigger: la app solo la lee). Sirve para la auditoría (GlobalG.A.P. / BPA): quién cargó,
 * quién corrigió qué y cuándo, y quién anuló.
 */
export type Accion = 'alta' | 'correccion' | 'anulacion' | 'restauracion'
export interface FilaHistorial { accion: Accion; user_id: string | null; at: string; cambios: Record<string, { antes: unknown; despues: unknown }> }

/** Cómo se llaman las cosas que se muestran (personas, productos, fincas, cuadros). */
export interface Nombres { persona(uid: string | null): string; producto(id: string): string | undefined; finca(id: string): string | undefined; cuadros(ids: string[], fincaId?: string): string; cuadrilla?(id: string): string | undefined }

const VERBO: Record<Accion, string> = { alta: 'cargó', correccion: 'corrigió', anulacion: 'anuló', restauracion: 'restauró' }
const ETIQUETA: Record<string, string> = {
  fecha: 'Fecha', nota: 'Nota', hora: 'Hora', apl: 'Quién aplicó', resp: 'Responsable técnico', receta: 'Receta', maq: 'Máquina', caldo: 'Caldo (L/ha)', clima: 'Clima',
  cu: 'Finca', cuadros: 'Cuadros', items: 'Productos', n: 'Bines', kgBin: 'Kg por bin', dest: 'Destino', carencia: 'Cosecha en carencia', cuadrilla: 'Cuadrilla',
}
const vacio = (v: unknown) => v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as object).length)
const num = (x: unknown) => String(x).replace('.', ',')

/** Un valor suelto, legible. */
function texto(campo: string, v: unknown, N: Nombres): string {
  if (vacio(v)) return '(vacío)'
  if (campo === 'fecha' && typeof v === 'string') return fmtDate(v)
  if (campo === 'clima') return climaTexto(v as ClimaCura) || '(vacío)'
  if (campo === 'cu') return (Array.isArray(v) ? v : [v]).map((id) => N.finca(String(id)) ?? 'finca quitada').join(', ')
  if (campo === 'cuadros') {
    if (Array.isArray(v)) return N.cuadros(v as string[])
    return Object.entries(v as Record<string, string[]>).map(([f, l]) => `${N.finca(f) ?? 'finca'}: ${N.cuadros(l, f)}`).join('; ')
  }
  if (campo === 'cuadrilla') return N.cuadrilla?.(String(v)) ?? 'cuadrilla quitada'
  if (campo === 'dest') return v === 'exportacion' ? 'exportación' : 'mercado interno'
  if (campo === 'carencia') { const c = v as { motivo?: string }; return c.motivo ? `sí (motivo: ${c.motivo})` : 'sí' }
  if (typeof v === 'number') return num(v)
  if (typeof v === 'string') return v
  return JSON.stringify(v)
}

/** Diferencias entre dos listas de productos de una cura, una línea por producto. */
function cambiosItems(antes: ItemCura[], despues: ItemCura[], N: Nombres): string[] {
  const nombre = (i: ItemCura) => i.car?.n ?? N.producto(i.p) ?? 'producto quitado'
  const a = new Map(antes.map((i) => [i.p, i])), d = new Map(despues.map((i) => [i.p, i]))
  const out: string[] = []
  for (const [p, i] of d) {
    const v = a.get(p)
    if (!v) { out.push(`Agregó ${nombre(i)} (${num(i.dosis)})`); continue }
    if (v.dosis !== i.dosis) out.push(`Dosis de ${nombre(i)}: ${num(v.dosis)} → ${num(i.dosis)}`)
    if ((v.plaga ?? '') !== (i.plaga ?? '')) out.push(`Plaga de ${nombre(i)}: ${v.plaga || '(vacío)'} → ${i.plaga || '(vacío)'}`)
    // Lote del envase (lo suma el stock de insumos): se compara tal cual, venga con la forma que venga.
    const lote = (x: ItemCura) => { const l = (x as ItemCura & { lote?: { l?: string; vto?: string } }).lote; return l ? [l.l, l.vto && `vence ${fmtDate(l.vto)}`].filter(Boolean).join(', ') || '(sin dato)' : '(vacío)' }
    if (JSON.stringify((v as { lote?: unknown }).lote ?? null) !== JSON.stringify((i as { lote?: unknown }).lote ?? null)) out.push(`Lote de ${nombre(i)}: ${lote(v)} → ${lote(i)}`)
  }
  for (const [p, v] of a) if (!d.has(p)) out.push(`Quitó ${nombre(v)} (${num(v.dosis)})`)
  return out
}

/** Las líneas de "qué cambió" de una fila, en el orden en que se cargan los datos. */
export function lineasCambios(f: FilaHistorial, N: Nombres): string[] {
  const orden = Object.keys(ETIQUETA)
  const campos = Object.keys(f.cambios ?? {}).filter((k) => k !== 'foto').sort((x, y) => (orden.indexOf(x) + 1 || 99) - (orden.indexOf(y) + 1 || 99))
  return campos.flatMap((k) => {
    const { antes, despues } = f.cambios[k]
    if (k === 'items' && Array.isArray(antes) && Array.isArray(despues)) return cambiosItems(antes as ItemCura[], despues as ItemCura[], N)
    const a = texto(k, antes, N), d = texto(k, despues, N)
    return a === d ? [] : [`${ETIQUETA[k] ?? k}: ${a} → ${d}`]
  })
}

/** "10 dic 2026, 14:05" en la hora del equipo. */
export function cuando(at: string): string {
  const d = new Date(at); if (Number.isNaN(d.getTime())) return at
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return `${fmtDate(iso)}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Encabezado de una fila: "Juan corrigió". */
export const titulo = (f: FilaHistorial, N: Nombres) => `${N.persona(f.user_id)} ${VERBO[f.accion] ?? f.accion}`
