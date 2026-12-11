import { useState } from 'react'
import { useAuth } from './AuthProvider'
import { useData } from './DataProvider'
import { useConfirm } from '../ui/Dialog'
import { useCuadros, useCuras, useFincas, useProductos, useRows } from './hooks'
import { CuadroPicker, Field, nombresCuadros } from './ui'
import { ProductoFoto } from './productos'
import { can } from '../plans/plans'
import { estadoReceta, recetasPendientes, responsableDeReceta, validarReceta, type EstadoReceta } from '../domain/recetas'
import { fmtDate, todayISO } from '../domain/dates'
import type { Receta } from '../domain/types'
import { uuidv7 } from '../lib/ids'

const MAT_KEY = 'fincapp.matricula'
const ESTADO: Record<EstadoReceta, string> = { pendiente: 'Para aplicar', aplicada: 'Aplicada', vencida: 'Vencida', anulada: 'Anulada' }

/** Recetas (órdenes de cura) firmadas por el agrónomo o el Dueño. Quien carga curas las aplica de un toque; quien firma, las crea y las anula. */
export function Recetas({ onAplicar }: { onAplicar(r: { id: string; f: Receta }): void }) {
  const org = useAuth().org!, { store } = useData(), ask = useConfirm()
  const recetas = useRows<Receta>('receta'), curas = useCuras(), fincas = useFincas(), cuadros = useCuadros(), { map } = useProductos()
  const [nueva, setNueva] = useState(false), [verTodas, setVerTodas] = useState(false), hoy = todayISO()
  const firma = can.firmarRecetas(org.role), aplica = can.loadOperations(org.role)
  const pend = recetasPendientes(recetas, curas, hoy)
  const otras = [...recetas].filter((r) => !pend.includes(r)).sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : -1)).slice(0, 10)
  if (!recetas.length && !firma) return null
  const cols = (id: string) => fincas.find((f) => f.id === id)?.f.cols ?? 1
  const donde = (r: Receta) => `${fincas.find((f) => f.id === r.cu)?.f.n ?? '—'}${r.cuadros?.length ? ` (${nombresCuadros(r.cuadros, cuadros, cols(r.cu))})` : ''}`
  const fila = (r: { id: string; f: Receta }) => { const e = estadoReceta(r, curas, hoy)
    return <li key={r.id} className="receta"><div className="between wrap"><span><strong>{donde(r.f)}</strong> · {r.f.motivo} <span className={`pill2 ${e === 'pendiente' ? 'warn' : e === 'aplicada' ? 'ok' : ''}`}>{ESTADO[e]}</span></span>
      <span className="acciones">{e === 'pendiente' && aplica && <button className="btn small primary" onClick={() => onAplicar(r)}>Aplicar</button>}
        {e === 'pendiente' && firma && <button className="link bad" onClick={async () => { if (await ask({ title: '¿Anular la receta?', body: 'Deja de aparecer para aplicar. Queda en el historial.', ok: 'Anular', danger: true })) void store.patch('receta', r.id, { anulada: true }) }}>Anular</button>}</span></div>
      <p className="small">{r.f.items.map((i) => `${map[i.p]?.n ?? 'Producto quitado'} ${String(i.dosis).replace('.', ',')} ${map[i.p]?.u ?? ''}${i.plaga ? ` (${i.plaga})` : ''}`).join(' + ')}</p>
      <p className="muted small">Firmó {responsableDeReceta(r.f)} el {fmtDate(r.f.fecha)}{r.f.nro ? ` · receta n° ${r.f.nro}` : ''}{r.f.hasta ? ` · aplicar hasta el ${fmtDate(r.f.hasta)}` : ''}{r.f.nota ? ` · ${r.f.nota}` : ''}</p></li> }
  return <section className="card recetas"><div className="between"><h2>Recetas del agrónomo</h2>{firma && !nueva && <button className="btn small primary" onClick={() => setNueva(true)}>+ Nueva receta</button>}</div>
    {nueva && <RecetaForm onClose={() => setNueva(false)} />}
    {pend.length ? <ul className="plain">{pend.map(fila)}</ul> : <p className="muted small">No hay recetas para aplicar.{firma ? ' Las que firmes le aparecen acá al Encargado para aplicarlas.' : ''}</p>}
    {otras.length > 0 && <><button className="link" aria-expanded={verTodas} onClick={() => setVerTodas(!verTodas)}>{verTodas ? 'Ocultar las anteriores' : `Ver las anteriores (${otras.length})`}</button>{verTodas && <ul className="plain">{otras.map(fila)}</ul>}</>}
  </section>
}

function RecetaForm({ onClose }: { onClose(): void }) {
  const { user } = useAuth(), { store } = useData(), fincas = useFincas(), cuadros = useCuadros(), { rows: prods, map } = useProductos()
  const [cu, setCu] = useState(fincas.length === 1 ? fincas[0].id : ''), [sel, setSel] = useState<string[]>([])
  const [items, setItems] = useState<{ p: string; dosis: string; plaga: string }[]>([]), [motivo, setMotivo] = useState(''), [nota, setNota] = useState('')
  const [mat, setMat] = useState(() => localStorage.getItem(MAT_KEY) ?? ''), [nro, setNro] = useState(''), [hasta, setHasta] = useState(''), [err, setErr] = useState<string | null>(null)
  const finca = fincas.find((f) => f.id === cu)
  async function firmar() {
    const hoy = todayISO()
    const r: Receta = { fecha: hoy, cu, ...(sel.length ? { cuadros: sel } : {}), items: items.map((i) => ({ p: i.p, dosis: Number(i.dosis.replace(',', '.')) || 0, ...(i.plaga.trim() ? { plaga: i.plaga.trim() } : {}) })),
      motivo: motivo.trim(), ...(nota.trim() ? { nota: nota.trim() } : {}), firma: { u: user?.id ?? 'local', n: user?.name?.trim() || user?.email || 'Responsable técnico', f: hoy },
      ...(mat.trim() ? { mat: mat.trim() } : {}), ...(nro.trim() ? { nro: nro.trim() } : {}), ...(hasta ? { hasta } : {}) }
    const e = validarReceta(r); if (e) return setErr(e)
    localStorage.setItem(MAT_KEY, mat.trim())
    await store.patch('receta', uuidv7(), r as unknown as Record<string, unknown>); onClose()
  }
  return <div className="detail"><h3>Nueva receta</h3>
    <p>¿En qué finca?</p><div className="chips">{fincas.map((f) => <button key={f.id} className={`chip ${cu === f.id ? 'on' : ''}`} aria-pressed={cu === f.id} onClick={() => { setCu(f.id); setSel([]) }}>{f.f.n}</button>)}</div>
    {finca && <CuadroPicker titulo={`Cuadros de ${finca.f.n}`} cuadros={cuadros.filter((c) => c.f.finca_id === cu)} cols={finca.f.cols} sel={sel} onChange={setSel} />}
    <Field label="Motivo (plaga, enfermedad u objetivo)"><input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={120} placeholder="Ej.: carpocapsa, 2.ª generación" /></Field>
    {items.map((it, i) => { const p = map[it.p], set = (k: 'dosis' | 'plaga', v: string) => setItems(items.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
      return <div key={i} className="item cura-item"><ProductoFoto p={p} /><div className="cura-item-cuerpo"><div className="between"><strong>{p?.n}</strong><button className="link bad" onClick={() => setItems(items.filter((_, j) => j !== i))}>Quitar</button></div>
        <div className="cura-item-campos"><label>Dosis <span className="prow"><input aria-label={`Dosis de ${p?.n}`} inputMode="decimal" value={it.dosis} onChange={(e) => set('dosis', e.target.value)} /><span className="muted">{p?.u}</span></span></label>
          <label>Para qué plaga <input aria-label={`Plaga de ${p?.n}`} value={it.plaga} onChange={(e) => set('plaga', e.target.value)} placeholder="Opcional" maxLength={80} /></label></div></div></div> })}
    <p className="muted small">Productos:</p><div className="chips">{prods.map((p) => <button key={p.id} className="chip" onClick={() => setItems([...items, { p: p.id, dosis: String(p.f.d), plaga: p.f.plaga ?? '' }])}>+ {p.f.n}</button>)}</div>
    {!prods.length && <p className="muted small">Primero cargá los productos en “Mis productos”, más abajo.</p>}
    <div className="two"><Field label="Tu matrícula"><input value={mat} onChange={(e) => setMat(e.target.value)} maxLength={40} placeholder="Ej.: MP 1234" /></Field>
      <Field label="N° de receta agronómica (opcional)"><input value={nro} onChange={(e) => setNro(e.target.value)} maxLength={40} /></Field></div>
    <div className="two"><Field label="Aplicar hasta (opcional)"><input type="date" value={hasta} min={todayISO()} onChange={(e) => setHasta(e.target.value)} /></Field>
      <Field label="Indicaciones (opcional)"><input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} placeholder="Ej.: con viento menor a 10 km/h" /></Field></div>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="quick"><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={() => void firmar()}>Firmar receta</button></div></div>
}
