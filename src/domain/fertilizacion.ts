import { haNeta } from './cuadros'
import type { Row } from './carencia'
import type { Cuadro, Fertilizacion, Fertilizante, Finca, ItemFert, MetodoFert } from './types'
import { numero } from './aplicacion'

/** Cómo se aplicó el fertilizante. */
export const METODOS: Record<MetodoFert, string> = { fertirriego: 'Fertirriego', suelo: 'Al suelo', foliar: 'Foliar' }
export const PRESENTACIONES = ['Granulado', 'Soluble', 'Líquido', 'Foliar', 'Orgánico / enmienda'] as const
/** Sugerencias para el equipo según el método (se puede escribir cualquier otro). */
export const EQUIPOS = ['Inyector de fertirriego', 'Venturi', 'Fertilizadora al voleo', 'Fertilizadora localizada', 'A mano', 'Pulverizadora hidroneumática (turbina)', 'Mochila'] as const

/** Cuadros donde se aplicó en esa finca; `null` = la finca entera. */
export function cuadrosDeFert(x: Pick<Fertilizacion, 'cuadros'>, fincaId: string): string[] | null {
  const sel = x.cuadros?.[fincaId]
  return sel && sel.length ? sel : null
}

export interface FormFertilizante { n: string; t: string; N: string; P: string; K: string; otros: string; d: string; u: 'kg/ha' | 'L/ha'; dens: string; foto?: string }
export const FERTILIZANTE_VACIO: FormFertilizante = { n: '', t: '', N: '', P: '', K: '', otros: '', d: '', u: 'kg/ha', dens: '', foto: undefined }

/** Del formulario al fertilizante guardado, o el error para mostrar. Los porcentajes vacíos cuentan como 0. */
export function fertilizanteDeForm(f: FormFertilizante): { ok: Fertilizante } | { error: string } {
  const n = f.n.trim().replace(/\s+/g, ' ')
  if (!n) return { error: 'Escribí el nombre del fertilizante.' }
  const pct = (s: string, nombre: string) => { if (!s.trim()) return 0; const v = numero(s); return v === undefined || v < 0 || v > 100 ? nombre : v }
  const N = pct(f.N, 'N'), P = pct(f.P, 'P₂O₅'), K = pct(f.K, 'K₂O')
  for (const v of [N, P, K]) if (typeof v === 'string') return { error: `Revisá el ${v}: tiene que ser un porcentaje entre 0 y 100.` }
  if ((N as number) + (P as number) + (K as number) > 100) return { error: 'N + P₂O₅ + K₂O no puede pasar de 100 %.' }
  const d = numero(f.d)
  if (d === undefined || d <= 0) return { error: 'Escribí la dosis habitual por hectárea (un número mayor que 0).' }
  let dens: number | null = null
  if (f.u === 'L/ha' && f.dens.trim()) { const v = numero(f.dens); if (v === undefined || v < 0.5 || v > 2.5) return { error: 'Revisá la densidad: en kg por litro, entre 0,5 y 2,5 (la dice la etiqueta).' }; dens = v }
  return { ok: { n, t: f.t.trim(), N: N as number, P: P as number, K: K as number, ...(f.otros.trim() ? { otros: f.otros.trim() } : {}), d, u: f.u, ...(f.u === 'L/ha' ? { dens } : {}), ...(f.foto ? { foto: f.foto } : {}) } }
}

/** "15-15-15" o "32-0-0" (con coma decimal). */
export const grado = (g: Pick<Fertilizante, 'N' | 'P' | 'K'>) => [g.N, g.P, g.K].map((x) => String(x).replace('.', ',')).join('-')

export interface Unidades { N: number; P: number; K: number }
/** Unidades de N, P₂O₅ y K₂O por hectárea (kg/ha) de un ítem. `null` si es líquido y no sabemos la densidad. */
export function unidadesItem(it: ItemFert, f?: Pick<Fertilizante, 'N' | 'P' | 'K' | 'u' | 'dens'>): Unidades | null {
  const g = it.g ?? f; if (!g) return null
  const kg = g.u === 'L/ha' ? (g.dens ? it.dosis * g.dens : null) : it.dosis
  if (kg == null) return null
  const r = (x: number) => Math.round(kg * x) / 100
  return { N: r(g.N), P: r(g.P), K: r(g.K) }
}
/** Suma de las unidades por ha de toda la fertilización (lo que no se puede calcular no suma). */
export function unidadesFert(x: Pick<Fertilizacion, 'items'>, map: Record<string, Fertilizante>): Unidades & { incompleto: boolean } {
  const t = { N: 0, P: 0, K: 0, incompleto: false }
  for (const it of x.items) { const u = unidadesItem(it, map[it.p]); if (!u) { t.incompleto = true; continue } t.N += u.N; t.P += u.P; t.K += u.K }
  const r = (v: number) => Math.round(v * 100) / 100
  return { N: r(t.N), P: r(t.P), K: r(t.K), incompleto: t.incompleto }
}
/** "N 46 · P₂O₅ 0 · K₂O 30 kg/ha" */
export const unidadesTexto = (u: Unidades) => `N ${fmt(u.N)} · P₂O₅ ${fmt(u.P)} · K₂O ${fmt(u.K)} kg/ha`
const fmt = (x: number) => x.toLocaleString('es-AR', { maximumFractionDigits: 1 })

/** Ítems a guardar: la dosis como número y la copia del grado (los ya guardados conservan la suya). */
export function itemsDeFert(items: { p: string; dosis: string; g?: ItemFert['g']; lote?: ItemFert['lote'] }[], map: Record<string, Fertilizante>): ItemFert[] {
  return items.map((i) => {
    const f = map[i.p], g = i.g ?? (f ? { n: f.n, N: f.N, P: f.P, K: f.K, u: f.u, ...(f.u === 'L/ha' ? { dens: f.dens ?? null } : {}) } : undefined)
    return { p: i.p, dosis: numero(i.dosis) ?? 0, ...(i.lote ? { lote: i.lote } : {}), ...(g ? { g } : {}) }
  })
}

export interface FormFert { met: MetodoFert | ''; hora: string; apl: string; maq: string; resp: string }
export const FORM_FERT_VACIO: FormFert = { met: '', hora: '', apl: '', maq: '', resp: '' }

export function validarFormFert(f: FormFert): string | null {
  if (!f.met) return 'Elegí cómo lo aplicaste: fertirriego, al suelo o foliar.'
  if (f.hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.hora)) return 'Revisá la hora (por ejemplo 07:30).'
  return null
}
/** Lo que se guarda: solo lo cargado; al corregir (`correccion`) se vacía lo que se borró (un patch no puede sacar un campo). */
export function camposFert(f: FormFert, correccion = false): Pick<Fertilizacion, 'met' | 'hora' | 'apl' | 'maq' | 'resp'> {
  const t = (s: string) => s.trim().replace(/\s+/g, ' ')
  const base = correccion ? { hora: '', apl: '', maq: '', resp: '' } : {}
  return { ...base, met: f.met as MetodoFert, ...(f.hora ? { hora: f.hora } : {}), ...(t(f.apl) ? { apl: t(f.apl) } : {}), ...(t(f.maq) ? { maq: t(f.maq) } : {}), ...(t(f.resp) ? { resp: t(f.resp) } : {}) }
}
export const formDeFert = (x: Partial<Fertilizacion>): FormFert => ({ met: x.met ?? '', hora: x.hora ?? '', apl: x.apl ?? '', maq: x.maq ?? '', resp: x.resp ?? '' })
/** Para no escribir lo mismo cada vez: método, aplicador, equipo y responsable de la última fertilización. */
export function sugerenciaFert(xs: Row<Fertilizacion>[]): FormFert {
  const u = [...xs].sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : a.f.fecha > b.f.fecha ? -1 : a.id < b.id ? 1 : -1))
  const de = <K extends 'apl' | 'maq' | 'resp'>(k: K) => u.find((x) => x.f[k])?.f[k] ?? ''
  return { ...FORM_FERT_VACIO, met: u[0]?.f.met ?? '', apl: de('apl'), maq: de('maq'), resp: de('resp') }
}

/** Hectáreas fertilizadas en una finca (cuadros elegidos o la finca entera). */
export function haFertilizadas(x: Pick<Fertilizacion, 'cuadros'>, fincaId: string, fincas: Row<Finca>[], cuadros: Row<Cuadro>[]): number | undefined {
  const sel = cuadrosDeFert(x, fincaId)
  const sum = (ids: string[]) => ids.reduce((a, id) => { const q = cuadros.find((x) => x.id === id); return a + (q ? haNeta(q.f) : 0) }, 0)   // superficie neta: lo plantado
  if (sel) { const h = sum(sel); return h > 0 ? h : undefined }
  const fha = fincas.find((f) => f.id === fincaId)?.f.ha
  if (fha && fha > 0) return fha
  const h = sum(cuadros.filter((q) => q.f.finca_id === fincaId && !q.f.tipo).map((q) => q.id)); return h > 0 ? h : undefined
}

/** FERTILIZANTES DE EJEMPLO, con su grado típico. Verificá el de tu etiqueta. */
export const FERTILIZANTES_EJEMPLO: Fertilizante[] = [
  { n: 'Urea', t: 'Granulado', N: 46, P: 0, K: 0, d: 150, u: 'kg/ha' },
  { n: 'Nitrato de calcio', t: 'Soluble', N: 15.5, P: 0, K: 0, otros: 'Ca 19 %', d: 100, u: 'kg/ha' },
  { n: 'Nitrato de potasio', t: 'Soluble', N: 13, P: 0, K: 46, d: 100, u: 'kg/ha' },
  { n: 'Fosfato monoamónico (MAP)', t: 'Soluble', N: 12, P: 61, K: 0, d: 50, u: 'kg/ha' },
  { n: 'Sulfato de potasio', t: 'Granulado', N: 0, P: 0, K: 50, otros: 'S 18 %', d: 150, u: 'kg/ha' },
  { n: 'UAN 32', t: 'Líquido', N: 32, P: 0, K: 0, d: 100, u: 'L/ha', dens: 1.32 },
]
