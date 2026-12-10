import { useEffect, useState } from 'react'
import { supabase } from '../supabase/client'
import { useAuth } from './AuthProvider'
import { useEquipo } from './equipo'
import { cuando, lineasCambios, titulo, type FilaHistorial, type Nombres } from '../domain/correcciones'

/**
 * Quién cargó, corrigió o anuló un registro (cura o cosecha) y qué cambió. Lo guarda el servidor al sincronizar
 * (tabla record_history, solo lectura para la app), así que se ve con internet y en modo nube.
 */
export function HistorialRegistro({ id, nombres }: { id: string; nombres: Omit<Nombres, 'persona'> }) {
  const { mode, org } = useAuth(), equipo = useEquipo()
  const [filas, setFilas] = useState<FilaHistorial[] | null>(null), [err, setErr] = useState<string | null>(null)
  const nube = mode === 'cloud' && !!supabase && !!org && org.id !== 'local'
  useEffect(() => {
    if (!nube) return
    let vivo = true
    void supabase!.from('record_history').select('accion,user_id,at,cambios').eq('record_id', id).order('at', { ascending: true })
      .then(({ data, error }) => { if (!vivo) return; if (error) setErr('No se pudo traer el historial. Probá de nuevo cuando tengas señal.'); else setFilas((data ?? []) as FilaHistorial[]) })
    return () => { vivo = false }
  }, [id, nube])
  if (!nube) return <p className="muted small hist-panel">El historial de cambios se guarda en la nube. En modo local no se registra.</p>
  if (err) return <p className="muted small hist-panel" role="status">{err}</p>
  if (!filas) return <p className="muted small hist-panel" role="status">Buscando el historial…</p>
  const N: Nombres = { ...nombres, persona: (u) => (u ? equipo.find((m) => m.u === u)?.n ?? 'Alguien que ya no está en el equipo' : 'El sistema') }
  return <div className="hist-panel"><h4>Historial de cambios</h4>
    {filas.length ? <ol className="plain hist">{filas.map((f, i) => { const l = lineasCambios(f, N)
      return <li key={i}><span><strong>{titulo(f, N)}</strong> <span className="muted small">· {cuando(f.at)}</span></span>{l.length > 0 && <ul>{l.map((x, j) => <li key={j}>{x}</li>)}</ul>}</li> })}</ol>
      : <p className="muted small">Sin cambios registrados todavía. Si se cargó o corrigió sin señal, aparece cuando se sincroniza. Lo cargado antes del 10/12/2026 no tiene historial.</p>}</div>
}
