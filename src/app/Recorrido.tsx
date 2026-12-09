import { useEffect, useRef, useState } from 'react'
import { useAuth } from './AuthProvider'
import { useData, useEjemplo } from './DataProvider'
import { go } from './router'
import { PASOS_RECORRIDO, recorridoVisto, marcarRecorridoVisto } from './pasosRecorrido'
import { Icon } from '../ui/icons'

const EVENTO = 'fincapp:recorrido'
/** Abre el recorrido de bienvenida desde cualquier pantalla (por ejemplo, desde Cuenta). */
export const abrirRecorrido = () => dispatchEvent(new Event(EVENTO))

/**
 * Recorrido de bienvenida: 5 pasos cortos que llevan a cada pantalla y resaltan qué tocar.
 * Se abre solo la primera vez que alguien entra sin fincas; se puede saltear y volver a ver desde Cuenta.
 * No es un diálogo modal: la pantalla de atrás se puede usar mientras tanto.
 */
export function Recorrido() {
  const { user, org } = useAuth(), { store } = useData(), ej = useEjemplo()
  const [paso, setPaso] = useState<number | null>(null), panel = useRef<HTMLDivElement>(null)
  const uid = user?.id ?? 'local'

  // Primera vez: sin fincas y sin haberlo visto (ni salteado) en este equipo.
  useEffect(() => {
    if (ej.activo || recorridoVisto(uid)) return
    let vivo = true; void store.list('finca').then((f) => { if (vivo && !f.length) setPaso(0) }); return () => { vivo = false }
  }, [store, uid, ej.activo])
  useEffect(() => { const f = () => setPaso(0); addEventListener(EVENTO, f); return () => removeEventListener(EVENTO, f) }, [])

  const p = paso === null ? null : PASOS_RECORRIDO[paso]
  // Lleva a la pantalla del paso y resalta el elemento (puede tardar un poco en aparecer).
  useEffect(() => {
    if (!p) return
    go(p.page)
    let el: Element | null = null, n = 0
    const t = setInterval(() => {
      el = p.foco ? document.querySelector(p.foco) : null
      if (el || ++n > 20) { clearInterval(t); if (el) { el.classList.add('tour-foco'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }) } }
    }, 100)
    panel.current?.focus()
    return () => { clearInterval(t); el?.classList.remove('tour-foco') }
  }, [paso])
  useEffect(() => {
    if (paso === null) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar() }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [paso])

  if (!p || paso === null) return null
  function cerrar() { marcarRecorridoVisto(uid); setPaso(null) }
  const ultimo = paso === PASOS_RECORRIDO.length - 1
  return <div ref={panel} className="tour" role="dialog" aria-modal="false" aria-labelledby="tour-t" aria-describedby="tour-b" tabIndex={-1}>
    <div className="between"><span className="muted small">Paso {paso + 1} de {PASOS_RECORRIDO.length}</span>
      <button className="link small" onClick={cerrar}>{ultimo ? 'Cerrar' : 'Saltear'}</button></div>
    <h2 id="tour-t"><Icon n={p.icono} size={20} /> {p.t}</h2>
    <p id="tour-b">{p.b}</p>
    {ultimo && !ej.activo && <p className="muted small">¿Querés ver cómo queda con datos? Abrí la finca de ejemplo: está aparte de {org?.name ?? 'tu empresa'} y la borrás cuando quieras.</p>}
    <div className="tour-pie"><ol className="tour-dots" aria-hidden="true">{PASOS_RECORRIDO.map((_, i) => <li key={i} className={i === paso ? 'on' : i < paso ? 'done' : ''} />)}</ol>
      <div className="quick">{paso > 0 && <button className="btn small ghost" onClick={() => setPaso(paso - 1)}>Atrás</button>}
        {ultimo ? <>{!ej.activo && <button className="btn small" onClick={() => { cerrar(); ej.ver() }}>Ver finca de ejemplo</button>}<button className="btn small primary" onClick={() => { cerrar(); go(ej.activo ? 'inicio' : 'fincas') }}>{ej.activo ? 'Listo' : 'Cargar mi finca'}</button></>
          : <button className="btn small primary" onClick={() => setPaso(paso + 1)}>Siguiente</button>}</div></div>
  </div>
}
