import { useEffect, useState, useSyncExternalStore } from 'react'
import { alCambiarActualizacion, estadoActualizacion } from './actualizar'
import { activar, alCambiarPref, guardarPref, permiso, prefAvisos, reprogramar, soporte, yaDecidio, type Permiso } from './avisos-cel'
import { useCuras, useFincas, useProductos, useTareas } from './hooks'
import { useData } from './DataProvider'
import { useAuth } from './AuthProvider'
import { TIPOS_AVISO, type DiasClima } from '../domain/avisos'

/** Pronóstico guardado por la pantalla Clima (se actualiza al abrir Inicio). */
const climaGuardado = (): DiasClima | null => { try { return JSON.parse(localStorage.getItem('fincapp.wx2') || 'null')?.daily ?? null } catch { return null } }
export const CLIMA_EVENTO = 'fincapp:clima'
const usePref = () => useSyncExternalStore(alCambiarPref, () => localStorage.getItem('fincapp.avisos') ?? '')

/**
 * Invisible: mantiene programados los avisos del celular con los datos de este equipo.
 * Si la persona todavía no eligió, muestra una vez la invitación a activarlos.
 */
export function AvisosCelular() {
  const fincas = useFincas(), curas = useCuras(), tareas = useTareas(), { map } = useProductos()
  const act = useSyncExternalStore(alCambiarActualizacion, estadoActualizacion), prefTxt = usePref()
  const [clima, setClima] = useState(climaGuardado)
  const yo = useAuth().user?.id ?? null
  // Finca de ejemplo (tutorial): no se programan avisos con datos inventados; quedan los de la empresa real.
  const ejemplo = !!(useData() as { ejemplo?: boolean }).ejemplo
  useEffect(() => { const f = () => setClima(climaGuardado()); window.addEventListener(CLIMA_EVENTO, f); return () => window.removeEventListener(CLIMA_EVENTO, f) }, [])
  useEffect(() => {
    if (ejemplo) return
    const t = setTimeout(() => { reprogramar({ fincas, curas, prods: map, tareas, clima, yo, apk: act.tipo === 'apk' ? act.version : null }).catch((e) => console.warn('No se pudieron programar los avisos', e)) }, 1500)
    return () => clearTimeout(t)
  }, [fincas, curas, map, tareas, clima, yo, act, prefTxt, ejemplo])
  return ejemplo ? null : <InvitarAvisos />
}

function InvitarAvisos() {
  usePref()
  const [p, setP] = useState<Permiso | null>(null), [busy, setBusy] = useState(false)
  useEffect(() => { if (soporte()) void permiso().then(setP).catch(() => setP('denied')) }, [])
  if (!soporte() || yaDecidio() || p !== 'prompt') return null
  return <div className="banner info" role="status"><strong>¿Te avisamos al celular?</strong> <span className="small">Heladas, cuando una finca sale de carencia y tus tareas del día. Funciona sin señal.</span>
    <div className="quick"><button className={`btn small primary ${busy ? 'busy' : ''}`} disabled={busy} onClick={() => { setBusy(true); void activar().finally(() => setBusy(false)) }}>Activar avisos</button>
      <button className="btn small ghost" onClick={() => guardarPref({ ...prefAvisos(), on: false })}>Ahora no</button></div></div>
}

/** Tarjeta de Cuenta: prender o apagar los avisos de este equipo y elegir cuáles. */
export function AvisosConfig() {
  usePref()
  const s = soporte(), pref = prefAvisos(), [p, setP] = useState<Permiso | null>(null), [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { if (s) void permiso().then(setP).catch(() => setP('denied')) }, [s, pref.on])
  if (!s) return <section className="card"><h2>Avisos al celular</h2><p className="muted">En la app de Windows todavía no hay avisos. Instalá FincApp en el celular (Android) desde la página de descarga para recibirlos.</p></section>
  const bloqueado = p === 'denied'
  async function prender(on: boolean) {
    setMsg(null)
    if (!on) return guardarPref({ ...pref, on: false })
    if (!(await activar())) setMsg(s === 'android' ? 'El celular no dio permiso. Activalo en Ajustes > Apps > FincApp > Notificaciones.' : 'El navegador bloqueó los avisos. Habilitalos desde el candado de la barra de direcciones.')
  }
  return <section className="card"><h2>Avisos al celular</h2>
    <p className="muted small">{s === 'android' ? 'Se programan en este celular y llegan aunque FincApp esté cerrada o no haya señal.' : 'En el navegador los avisos llegan solo mientras FincApp está abierta. Para recibirlos siempre, instalá la app de Android.'}</p>
    <label className="check"><input type="checkbox" checked={pref.on && !bloqueado} disabled={bloqueado && !pref.on && s === 'web'} onChange={(e) => void prender(e.target.checked)} /><span><strong>Recibir avisos en este equipo</strong></span></label>
    {pref.on && !bloqueado && <div style={{ display: 'grid', gap: 10, margin: '10px 0 4px 28px' }}>{TIPOS_AVISO.filter((t) => s === 'android' || t.k !== 'version').map((t) => <label key={t.k} className="check"><input type="checkbox" checked={pref[t.k]} onChange={(e) => guardarPref({ ...pref, [t.k]: e.target.checked })} /><span>{t.t}<br /><small className="muted">{t.s}</small></span></label>)}</div>}
    {bloqueado && <p className="note">{s === 'android' ? 'Las notificaciones de FincApp están apagadas en el celular. Activalas en Ajustes > Apps > FincApp > Notificaciones.' : 'Este navegador tiene bloqueados los avisos de FincApp. Habilitalos desde el candado de la barra de direcciones.'}</p>}
    <p className="muted small">El aviso de helada usa el pronóstico de la pantalla Clima. Los avisos son de la empresa que tenés abierta.</p>
    {msg && <p className="err" role="status">{msg}</p>}</section>
}
