import { climaDeHora, juntarPuntos, metAPuntos, metUrl, type PuntoClima } from './clima-met'

/**
 * Clima para la cura, de MET Norway (mismo proveedor y mismas condiciones que la pantalla Clima).
 * Se guarda en el equipo hora por hora (`fincapp.wxh`) y no se vuelve a pedir antes de 1 h para el mismo lugar.
 */
const KEY = 'fincapp.wxh'
interface Cache { t: number; lat: number; lng: number; pts: PuntoClima[] }
const leer = (): Cache | null => { try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); return c && Array.isArray(c.pts) ? c : null } catch { return null } }

/** Dónde pedir el clima: la finca (centro del contorno o primer lugar marcado) o, si no tiene, el lugar elegido en Clima. */
export function lugarClima(finca: [number, number] | null): { lat: number; lng: number } | null {
  if (finca) return { lat: finca[0], lng: finca[1] }
  try { const l = JSON.parse(localStorage.getItem('fincapp.loc') || 'null'); return l && Number.isFinite(l.lat) && Number.isFinite(l.lng) ? l : null } catch { return null }
}

/** El clima de MET para un instante, o null si no hay dato para esa hora (o no hay señal y no estaba guardado). */
export async function climaParaCura(l: { lat: number; lng: number }, ms: number): Promise<PuntoClima | null> {
  const lat = +l.lat.toFixed(4), lng = +l.lng.toFixed(4), ahora = Date.now()
  let c = leer()
  const mismo = !!c && Math.abs(c.lat - lat) < 0.01 && Math.abs(c.lng - lng) < 0.01
  if (!c || !mismo || ahora - c.t > 36e5) {
    try {
      const r = await fetch(metUrl(lat, lng)); if (!r.ok) throw new Error(String(r.status))
      c = { t: ahora, lat, lng, pts: juntarPuntos(mismo && c ? c.pts : [], metAPuntos(await r.json()), ahora) }
      try { localStorage.setItem(KEY, JSON.stringify(c)) } catch { /* lleno: sigue sin cache */ }
    } catch { if (!mismo) return null }
  }
  return c ? climaDeHora(c.pts, ms) : null
}
