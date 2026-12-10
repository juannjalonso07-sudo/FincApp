import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../AuthProvider'
import { useData } from '../DataProvider'
import { ENTIDADES_OPCIONALES, EVENTO, OPCIONALES, cambiar, guardarPrefs, leerPrefs, motivo, visible, type Estado, type Motivo, type Pref } from '../secciones'
import { Icon } from '../../ui/icons'

/** Qué tipos de registro opcionales ya tienen algo cargado en la empresa (o en la finca de ejemplo, si se la está mirando). */
function useConDatos(): ReadonlySet<string> {
  const { store } = useData(), [s, setS] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    let alive = true
    const load = () => void Promise.all(ENTIDADES_OPCIONALES.map(async (e) => [e, (await store.list(e)).length > 0] as const))
      .then((r) => { if (alive) setS(new Set(r.filter(([, v]) => v).map(([e]) => e))) })
    load(); const offs = ENTIDADES_OPCIONALES.map((e) => store.subscribe(load, e))
    return () => { alive = false; offs.forEach((f) => f()) }
  }, [store])
  return s
}

/** Estado del menú para el usuario y la empresa abiertos. */
export function useSecciones() {
  const a = useAuth(), uid = a.user?.id ?? 'local', org = a.org!.id
  const [prefs, setPrefs] = useState(() => leerPrefs(uid, org)), conDatos = useConDatos()
  useEffect(() => { setPrefs(leerPrefs(uid, org)); const f = () => setPrefs(leerPrefs(uid, org)); window.addEventListener(EVENTO, f); return () => window.removeEventListener(EVENTO, f) }, [uid, org])
  const estado: Estado = useMemo(() => ({ prefs, conDatos, pro: a.org!.plan === 'pro' }), [prefs, conDatos, a.org])
  return {
    estado,
    poner: (k: string, p: Pref | 'auto') => guardarPrefs(uid, org, cambiar(prefs, k, p)),
    prenderTodas: () => guardarPrefs(uid, org, Object.fromEntries(OPCIONALES.map((s) => [s.k, 'on' as const]))),
  }
}

const TXT: Record<Motivo, string> = {
  elegida: 'La prendiste vos.', datos: 'Se prendió sola porque ya hay datos cargados.', pro: 'Viene con el plan Pro.',
  apagada: 'La apagaste vos. Lo cargado sigue guardado.', 'sin-usar': 'Se prende sola cuando cargues algo, o prendela ahora.',
}

export function Secciones({ titulos }: { titulos: Record<string, string> }) {
  const { estado, poner, prenderTodas } = useSecciones()
  const fijas = ['inicio', 'mapa', 'fincas', 'curacion', 'cosecha'].filter((k) => titulos[k])
  return <div className="page"><h1>Menú</h1>
    <p className="muted">Elegí qué secciones ver. Lo básico está siempre; el resto aparece solo cuando empezás a usarlo. Apagar una sección no borra nada y se cambia solo en este equipo.</p>
    <div className="card"><h2>Siempre a mano</h2>
      <div className="secc-fijas">{fijas.map((k) => <span key={k} className="chip"><Icon n={k} size={16} />{titulos[k]}{k === 'inicio' ? ' y Clima' : ''}</span>)}</div></div>
    <div className="card list secc-list"><h2>Para sumar cuando las necesites</h2>
      {OPCIONALES.filter((s) => titulos[s.k]).map((s) => {
        const on = visible(s.k, estado), m = motivo(s.k, estado), fijo = estado.prefs[s.k] !== undefined
        return <div key={s.k} className="row secc">
          <Icon n={s.k} /><div className="grow"><strong>{titulos[s.k]}</strong><span className="small muted">{s.para}</span>
            <span className="small">{TXT[m]}{fijo && <> <button className="link" onClick={() => poner(s.k, 'auto')}>Que se elija sola</button></>}</span></div>
          <button type="button" role="switch" aria-checked={on} aria-label={`${titulos[s.k]}: ${on ? 'se ve en el menú' : 'oculta'}`}
            className={`switch ${on ? 'on' : ''}`} onClick={() => poner(s.k, on ? 'off' : 'on')}><i /></button>
        </div>
      })}</div>
    <div className="quick"><button className="btn" onClick={prenderTodas}>Mostrar todas</button></div>
  </div>
}
