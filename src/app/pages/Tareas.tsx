import { useMemo, useRef, useState } from 'react'
import { useData } from '../DataProvider'
import { useAuth } from '../AuthProvider'
import { useCuadros, useFincas, useTareas } from '../hooks'
import { useEquipo } from '../equipo'
import { fmtDate, todayISO } from '../../domain/dates'
import { camposTarea, textoResp, validarTarea, valorResp, type FormTarea } from '../../domain/tareas'
import type { Tarea } from '../../domain/types'
import { achicarFoto, fotoValida } from '../../lib/foto'
import { uuidv7 } from '../../lib/ids'
import { useConfirm } from '../../ui/Dialog'
import { CuadroPicker, Empty, Field, nombresCuadros } from '../ui'

const vacio = (fecha: string): FormTarea => ({ t: '', fecha, cu: '', cuadros: [], resp: '', foto: undefined, nota: '' })

/** Foto de la tarea (cómo está la planta, el caño roto, dónde hay que trabajar): cámara o galería, achicada como las de los productos. */
function FotoTarea({ foto, onChange }: { foto?: string; onChange(f: string | undefined): void }) {
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  async function tomar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setBusy(true); setErr(null)
    try { onChange(await achicarFoto(file)) } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  return <div className="field"><span>Foto (opcional)</span>
    <div className="prod-elegir">
      {foto && <img className="prod-foto" src={foto} alt="Foto de la tarea" width={88} height={88} style={{ width: 88, height: 88 }} />}
      <div>
        <div className="quick">
          <button type="button" className={`btn small ${busy ? 'busy' : ''}`} disabled={busy} onClick={() => cam.current?.click()}>Sacar foto</button>
          <button type="button" className="btn small" disabled={busy} onClick={() => gal.current?.click()}>Elegir de la galería</button>
          {foto && <button type="button" className="btn small ghost" onClick={() => onChange(undefined)}>Quitar foto</button>}
        </div>
        <p className="muted small">{foto ? 'La ve quien tenga que hacer la tarea.' : 'Sirve para mostrar qué hay que hacer o dónde.'}</p>
        {err && <p className="err" role="alert">{err}</p>}
      </div>
    </div>
    <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void tomar(e)} />
    <input ref={gal} type="file" accept="image/*" hidden onChange={(e) => void tomar(e)} />
  </div>
}

export function Tareas() {
  const { store } = useData(), fincas = useFincas(), cuadros = useCuadros(), tareas = useTareas(), equipo = useEquipo(), hoy = todayISO(), ask = useConfirm()
  const yo = useAuth().user?.id ?? ''
  const [f, setF] = useState<FormTarea>(() => vacio(hoy)), [err, setErr] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null), [ver, setVer] = useState<'todas' | 'mias'>('todas'), [grande, setGrande] = useState<string | null>(null)
  const formRef = useRef<HTMLElement>(null)
  const editando = editId ? tareas.find((r) => r.id === editId) : undefined
  const cols = (id: string) => fincas.find((x) => x.id === id)?.f.cols ?? 1
  const qs = useMemo(() => cuadros.filter((c) => c.f.finca_id === f.cu), [cuadros, f.cu])
  const conEquipo = equipo.length > 1
  const otro = f.resp.startsWith('otro:')

  async function guardar() {
    const e = validarTarea(f); if (e) return setErr(e)
    const campos = camposTarea(f, equipo, yo, editando?.f)
    if (Object.keys(campos).length) await store.patch('tarea', editId ?? uuidv7(), campos as Record<string, unknown>)
    setF(vacio(hoy)); setErr(null); setEditId(null)
  }
  function editar(id: string) {
    const r = tareas.find((x) => x.id === id); if (!r) return
    setEditId(id); setErr(null)
    setF({ t: r.f.t, fecha: r.f.fecha, cu: r.f.cu ?? '', cuadros: r.f.cuadros ?? [], resp: valorResp(r.f.resp), foto: fotoValida(r.f.foto) ? r.f.foto : undefined, nota: r.f.nota ?? '' })
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  function cancelar() { setEditId(null); setF(vacio(hoy)); setErr(null) }
  async function quitar(id: string, t: string) {
    if (!(await ask({ title: `¿Quitar “${t}”?`, body: 'La tarea se borra para todo el equipo.', ok: 'Quitar tarea', danger: true }))) return
    if (editId === id) cancelar()
    await store.remove('tarea', id)
  }
  const donde = (t: Tarea) => {
    if (!t.cu) return null
    const n = fincas.find((x) => x.id === t.cu)?.f.n ?? ''
    return t.cuadros?.length ? `${n} (${nombresCuadros(t.cuadros, cuadros, cols(t.cu))})` : n
  }

  const lista = ver === 'mias' ? tareas.filter((r) => r.f.resp?.u === yo) : tareas
  const sorted = [...lista].sort((a, b) => Number(a.f.hecha) - Number(b.f.hecha) || (a.f.fecha < b.f.fecha ? -1 : 1))
  const opcion = (u: string, n: string) => u === yo ? `${n} (vos)` : n

  return <div className="page"><h1>Tareas</h1><p className="muted">Qué hay que hacer, dónde, para cuándo y quién se encarga.</p>
    <section className="card" ref={formRef}>
      {editando && <div className="banner info edicion" role="status"><span>Estás corrigiendo <strong>{editando.f.t}</strong>.</span><button className="btn small ghost" onClick={cancelar}>Cancelar corrección</button></div>}
      <div className="two"><Field label="¿Qué hay que hacer?"><input value={f.t} onChange={(e) => setF({ ...f, t: e.target.value })} maxLength={120} placeholder="Podar el lote 2" /></Field>
        <Field label="Para cuándo"><input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Field></div>
      <div className="two"><Field label="Finca (opcional)"><select value={f.cu} onChange={(e) => setF({ ...f, cu: e.target.value, cuadros: [] })}><option value="">Sin finca</option>{fincas.map((x) => <option key={x.id} value={x.id}>{x.f.n}</option>)}</select></Field>
        <Field label="¿Quién la hace?"><select value={otro ? 'otro:' : f.resp} onChange={(e) => setF({ ...f, resp: e.target.value })}>
          <option value="">Nadie en particular</option>
          {equipo.map((m) => <option key={m.u} value={m.u}>{opcion(m.u, m.n)}</option>)}
          <option value="otro:">Otra persona (sin la app)…</option></select></Field></div>
      {otro && <Field label="Nombre"><input value={f.resp.slice(5)} onChange={(e) => setF({ ...f, resp: 'otro:' + e.target.value })} maxLength={60} placeholder="Don Ramón, la cuadrilla de poda…" autoFocus /></Field>}
      {f.resp && !otro && f.resp !== yo && <p className="muted small">Si tiene los avisos activados en el celular, le llega un aviso apenas se sincronice.</p>}
      {!conEquipo && !otro && <p className="muted small">Cuando sumes gente en Equipo, vas a poder asignarles tareas.</p>}
      {f.cu && qs.length > 0 && <CuadroPicker key={`${editId ?? 'nueva'}:${f.cu}`} titulo="Cuadros de la tarea" cuadros={qs} cols={cols(f.cu)} sel={f.cuadros} onChange={(cuadros) => setF({ ...f, cuadros })} />}
      <Field label="Detalle (opcional)"><textarea value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} maxLength={500} rows={2} placeholder="Llevar la tijera grande, empezar por la hilera 10…" /></Field>
      <FotoTarea foto={f.foto} onChange={(foto) => setF({ ...f, foto })} />
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn primary" onClick={() => void guardar()}>{editando ? 'Guardar corrección' : '+ Agregar tarea'}</button></section>
    {conEquipo && <div className={`seg ${ver === 'mias' ? 'r' : ''}`} role="group" aria-label="Qué tareas ver" style={{ maxWidth: 320, marginBottom: 'var(--s3)' }}><i />
      <button type="button" aria-pressed={ver === 'todas'} onClick={() => setVer('todas')}>Todas</button>
      <button type="button" aria-pressed={ver === 'mias'} onClick={() => setVer('mias')}>Para mí</button></div>}
    <div className="list">{sorted.length === 0 && <Empty>{ver === 'mias' ? 'No tenés tareas asignadas.' : 'No hay tareas. ¡Todo al día!'}</Empty>}
      {sorted.map((r) => { const atrasada = !r.f.hecha && r.f.fecha < hoy, quien = textoResp(r.f, yo), lugar = donde(r.f), foto = fotoValida(r.f.foto) ? r.f.foto : null
        return <div key={r.id} className={`row tarea ${r.f.hecha ? 'done' : ''} ${editId === r.id ? 'on' : ''}`}><input type="checkbox" aria-label={`Hecha: ${r.f.t}`} checked={r.f.hecha} onChange={() => void store.patch('tarea', r.id, { hecha: !r.f.hecha })} />
          {foto && <button type="button" className="tarea-foto" onClick={() => setGrande(foto)} aria-label={`Ver foto de ${r.f.t}`}><img className="prod-foto" src={foto} alt="" width={44} height={44} style={{ width: 44, height: 44 }} /></button>}
          <span className="grow"><strong>{r.f.t}</strong>{quien && <> <span className={`pill2 ${r.f.resp?.u === yo ? 'ok' : 'neutral'}`}>{quien}</span></>}<br />
            <small className={atrasada ? 'err' : 'muted'}>{fmtDate(r.f.fecha)}{lugar ? ` · ${lugar}` : ''}{atrasada ? ' · atrasada' : ''}</small>
            {r.f.nota && <><br /><small className="muted">{r.f.nota}</small></>}</span>
          <span className="acciones"><button className="link" onClick={() => editar(r.id)}>Editar</button>
          <button className="link bad" onClick={() => void quitar(r.id, r.f.t)}>Quitar</button></span></div> })}</div>
    {grande && <div className="foto-grande" role="dialog" aria-label="Foto de la tarea" onClick={() => setGrande(null)}><img src={grande} alt="Foto de la tarea" /><button className="btn small" onClick={() => setGrande(null)}>Cerrar</button></div>}
  </div>
}

