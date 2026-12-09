/**
 * Pronóstico de MET Norway (Instituto Meteorológico de Noruega), API Locationforecast 2.0.
 * Gratis y con uso comercial permitido: datos bajo CC BY 4.0 / NLOD 2.0, citando "Datos de MET Norway".
 * Condiciones: https://docs.api.met.no/doc/TermsOfService · licencia: https://docs.api.met.no/doc/License
 * - Coordenadas con 4 decimales como máximo, no repetir la misma consulta antes de que venza (cache de 1 h),
 *   y nada de encabezados propios (el navegador no permite cambiar el User-Agent; se identifica por el Origin).
 * - Si el uso crece mucho, MET pide pasar las consultas por un servidor propio que guarde en cache.
 */
export const MET_URL = 'https://api.met.no/weatherapi/locationforecast/2.0/complete'
export const metUrl = (lat: number, lng: number) => `${MET_URL}?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}`

/** Un día del pronóstico, ya resumido para la pantalla y las alertas. Temperaturas en °C, lluvia en mm, viento en km/h. */
export interface Daily { time: string[]; tmax: number[]; tmin: number[]; lluvia: number[]; viento: number[]; rafaga: (number | null)[]; tormenta: boolean[] }

interface Paso { details?: Record<string, number>; summary?: { symbol_code?: string } }
interface Punto { time: string; data: { instant: { details: Record<string, number> }; next_1_hours?: Paso; next_6_hours?: Paso; next_12_hours?: Paso } }
export interface MetRespuesta { properties: { timeseries: Punto[] } }

const H = 36e5
/** Fecha local (AAAA-MM-DD) del equipo para un instante. */
export const diaLocal = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const trueno = (p?: Paso) => !!p?.summary?.symbol_code?.includes('thunder')

/** Pasa la serie horaria/6-horaria de MET a días locales. Descarta días con menos de 3 datos (el último suele venir cortado). */
export function metADias(j: MetRespuesta): Daily {
  const ts = j?.properties?.timeseries
  if (!Array.isArray(ts) || !ts.length) throw new Error('Pronóstico vacío')
  type Acc = { n: number; tmax: number; tmin: number; lluvia: number; viento: number; rafaga: number | null; tormenta: boolean }
  const dias = new Map<string, Acc>()
  const get = (k: string) => { let a = dias.get(k); if (!a) dias.set(k, a = { n: 0, tmax: -Infinity, tmin: Infinity, lluvia: 0, viento: 0, rafaga: null, tormenta: false }); return a }
  let lluviaHasta = -Infinity   // evita sumar dos veces la misma lluvia cuando se superponen el tramo de 1 h y el de 6 h
  for (const p of ts) {
    const t = Date.parse(p.time); if (!Number.isFinite(t)) continue
    const a = get(diaLocal(t)), d = p.data.instant.details
    a.n++
    if (Number.isFinite(d.air_temperature)) { a.tmax = Math.max(a.tmax, d.air_temperature); a.tmin = Math.min(a.tmin, d.air_temperature) }
    if (Number.isFinite(d.wind_speed)) a.viento = Math.max(a.viento, d.wind_speed * 3.6)
    if (Number.isFinite(d.wind_speed_of_gust)) a.rafaga = Math.max(a.rafaga ?? 0, d.wind_speed_of_gust * 3.6)
    if (trueno(p.data.next_1_hours) || trueno(p.data.next_6_hours)) a.tormenta = true
    const s6 = p.data.next_6_hours?.details
    // En el tramo horario ya están todas las horas; los máx./mín. de 6 h se usan solo donde los datos vienen cada 6 h.
    if (s6 && !p.data.next_1_hours) { const m = get(diaLocal(t + 3 * H)); if (Number.isFinite(s6.air_temperature_max)) m.tmax = Math.max(m.tmax, s6.air_temperature_max); if (Number.isFinite(s6.air_temperature_min)) m.tmin = Math.min(m.tmin, s6.air_temperature_min) }
    if (t >= lluviaHasta) {
      const r1 = p.data.next_1_hours?.details?.precipitation_amount, r6 = s6?.precipitation_amount
      if (Number.isFinite(r1)) { a.lluvia += r1!; lluviaHasta = t + H } else if (Number.isFinite(r6)) { a.lluvia += r6!; lluviaHasta = t + 6 * H }
    }
  }
  const out: Daily = { time: [], tmax: [], tmin: [], lluvia: [], viento: [], rafaga: [], tormenta: [] }
  for (const k of [...dias.keys()].sort()) {
    const a = dias.get(k)!; if (a.n < 3 || !Number.isFinite(a.tmax)) continue
    out.time.push(k); out.tmax.push(a.tmax); out.tmin.push(a.tmin); out.lluvia.push(Math.round(a.lluvia * 10) / 10); out.viento.push(a.viento); out.rafaga.push(a.rafaga); out.tormenta.push(a.tormenta)
  }
  if (!out.time.length) throw new Error('Pronóstico vacío')
  return out
}
