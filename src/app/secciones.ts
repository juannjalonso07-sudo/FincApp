/** Qué secciones se ven en el menú (lógica sin React, con tests).
 *
 *  Lo básico (Inicio con el clima, Mapa, Fincas, Curación y Cosecha) siempre está. El resto se prende solo cuando la
 *  empresa ya tiene datos de esa sección (así el productor grande no pierde nada), o a mano desde "Menú".
 *  La elección se guarda en este equipo, por usuario y empresa: no toca la base ni lo que ven los demás. */
export type Pref = 'on' | 'off'
export interface SeccionOpcional {
  k: string
  /** Para qué sirve, en una línea, para la pantalla Menú. */
  para: string
  /** Tipos de registro que, si hay alguno, prenden la sección sola. */
  ent: string[]
  /** Se prende sola en el plan Pro (secciones que no dependen de lo cargado). */
  pro?: boolean
}

/** Secciones que se pueden prender y apagar. Una sección que no esté acá ni en el menú de Cuenta se ve siempre. */
export const OPCIONALES: SeccionOpcional[] = [
  { k: 'riego', para: 'Turnos y horas de riego, con los mm que recibe cada cuadro.', ent: ['riego', 'riegocfg', 'turno'] },
  { k: 'fertilizacion', para: 'Qué fertilizante, cuánto y dónde, con las unidades de N-P-K.', ent: ['fertilizacion', 'fertilizante'] },
  { k: 'monitoreo', para: 'Trampas, conteo de plagas y estado de las plantas.', ent: ['monitoreo', 'trampa'] },
  { k: 'tareas', para: 'Lo que hay que hacer, a quién le toca y si ya se hizo.', ent: ['tarea'] },
  { k: 'cuadrillas', para: 'Gente de cosecha y lo que se le paga por bin.', ent: ['cuadrilla'] },
  { k: 'entregas', para: 'Lo que salió para el empaque o la venta, y lo que falta cobrar.', ent: ['entrega'] },
  { k: 'costos', para: 'Gastos e ingresos por cuadro y por finca en cada temporada.', ent: ['gasto'] },
  { k: 'mercado', para: 'Precios del Mercado Central para tu fruta (plan Pro).', ent: ['precio'], pro: true },
  { k: 'reportes', para: 'Cuaderno de campo en PDF y planillas para SENASA o el empaque.', ent: ['curacion', 'cosecha'] },
]
export const ENTIDADES_OPCIONALES = [...new Set(OPCIONALES.flatMap((s) => s.ent))]
const byK = new Map(OPCIONALES.map((s) => [s.k, s]))
export const esOpcional = (k: string) => byK.has(k)

export interface Estado { prefs: Record<string, Pref>; conDatos: ReadonlySet<string>; pro: boolean }
/** Por qué se ve (o no) una sección opcional. */
export type Motivo = 'elegida' | 'datos' | 'pro' | 'apagada' | 'sin-usar'
export function motivo(k: string, e: Estado): Motivo {
  const s = byK.get(k); if (!s) return 'elegida'
  const p = e.prefs[k]
  if (p === 'on') return 'elegida'
  if (p === 'off') return 'apagada'
  if (s.ent.some((x) => e.conDatos.has(x))) return 'datos'
  if (s.pro && e.pro) return 'pro'
  return 'sin-usar'
}
export const visible = (k: string, e: Estado) => !esOpcional(k) || ['elegida', 'datos', 'pro'].includes(motivo(k, e))

// ---------- guardado en este equipo ----------
const clave = (uid: string, org: string) => `fincapp.secciones:${uid}:${org}`
export function leerPrefs(uid: string, org: string): Record<string, Pref> {
  try {
    const o = JSON.parse(localStorage.getItem(clave(uid, org)) || '{}') as Record<string, unknown>
    return Object.fromEntries(Object.entries(o).filter(([k, v]) => byK.has(k) && (v === 'on' || v === 'off'))) as Record<string, Pref>
  } catch { return {} }
}
export const EVENTO = 'fincapp:secciones'
export function guardarPrefs(uid: string, org: string, prefs: Record<string, Pref>) {
  try { localStorage.setItem(clave(uid, org), JSON.stringify(prefs)) } catch { /* sin espacio: queda en memoria */ }
  window.dispatchEvent(new Event(EVENTO))
}
/** Cambia una sección. Prenderla o apagarla queda fijo; volver a "automático" la borra de las preferencias. */
export function cambiar(prefs: Record<string, Pref>, k: string, p: Pref | 'auto'): Record<string, Pref> {
  const n = { ...prefs }; if (p === 'auto') delete n[k]; else n[k] = p; return n
}
