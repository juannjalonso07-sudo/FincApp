import { centro } from './geo'
import { diffDays } from './dates'
import type { Finca } from './types'

/** Días antes del vencimiento del RUT en que empezamos a avisar. */
export const RUT_AVISO_DIAS = 60
/** Días antes del vencimiento en que sale el aviso al celular (0 = el mismo día). */
export const RUT_DIAS_AVISO = [30, 7, 0]

export type EstadoRut = { estado: 'vencido' | 'pronto' | 'vigente'; dias: number }
/** Cómo está el RUT (Registro Único de Tierras) respecto de hoy. `dias` = días que faltan (negativo si ya venció). Sin fecha: null. */
export function estadoRut(vto: string | undefined, hoy: string): EstadoRut | null {
  if (!vto || !/^\d{4}-\d{2}-\d{2}$/.test(vto)) return null
  const dias = diffDays(hoy, vto)
  return { estado: dias < 0 ? 'vencido' : dias <= RUT_AVISO_DIAS ? 'pronto' : 'vigente', dias }
}
/** Texto corto del estado del RUT para mostrar en la lista y en la ficha. */
export function textoRut(e: EstadoRut): string {
  if (e.estado === 'vencido') return e.dias === -1 ? 'RUT vencido ayer' : e.dias >= -RUT_AVISO_DIAS ? `RUT vencido hace ${-e.dias} días` : 'RUT vencido'
  if (e.dias === 0) return 'El RUT vence hoy'
  return e.dias === 1 ? 'El RUT vence mañana' : `El RUT vence en ${e.dias} días`
}

/** RENSPA de SENASA: 12.345.6.78901/23 (dos dígitos de provincia, partido, actividad, número y sufijo).
 *  Solo sirve para avisar si parece mal escrito: no se bloquea el guardado porque hay formatos viejos. */
export const RENSPA_RE = /^\d{2}\.\d{3}\.\d\.\d{5}\/\d{2}$/
export const renspaValido = (s: string) => RENSPA_RE.test(s.trim())

/** Ubicación de la finca: el centro del contorno dibujado en el mapa o, si no hay, el primer lugar marcado. */
export function ubicacionFinca(f: Finca): [number, number] | null {
  if (f.geo && f.geo.length >= 3) return centro(f.geo)
  return f.lug?.[0]?.p ?? null
}
export const textoCoord = (p: [number, number]) => `${p[0].toFixed(5)}, ${p[1].toFixed(5)}`

/** Sí / No / sin cargar, para casa, galpón y corriente. */
export const siNo = (b: boolean | undefined) => (b === true ? 'Sí' : b === false ? 'No' : '')
