import { useMemo, useRef, useState } from 'react'
import { useData } from '../DataProvider'
import { useConfirm } from '../../ui/Dialog'
import { useCuadros, useFincas, useMonitoreos, useTrampas, type Nav } from '../hooks'
import type { Row } from '../../domain/carencia'
import { addDays, diffDays, fmtDate, isISO, todayISO } from '../../domain/dates'
import { numero } from '../../domain/aplicacion'
import { ESP } from '../../domain/catalog'
import { ORGANOS, PLAGAS, escalaDe, estadoTrampa, fenDeForm, fenologiaActual, formDeTrampa, formTrampaVacio, historialTrampa, lecturasDeForm, nombrePlaga, pctObs, plagasPara, porSemana, proximoNombre, resumenMonitoreo, textoObs, trampaDeForm, validarLecturas, validarObs, type FormTrampa } from '../../domain/monitoreo'
import type { Monitoreo as Mon, ObsPlaga, OrganoObs, Trampa } from '../../domain/types'
import { uuidv7 } from '../../lib/ids'
import { CuadroPicker, Empty, Field, Pill, Steps, nombresCuadros } from '../ui'

interface LectForm { t: string; n: string; cap: boolean; piso: boolean }
interface ObsForm { plaga: string; pn: string; org: OrganoObs; rev: string; con: string; cuadros: string[] }
interface FenForm { esp: string; est: string; cuadros: string[] }
const OBS_VACIA: ObsForm = { plaga: '', pn: '', org: 'frutos', rev: '', con: '', cuadros: [] }
const coma = (x: number | null | undefined) => (x == null ? '—' : String(x).replace('.', ','))

/** Monitoreo de plagas y fenología: lecturas de trampas, lo que se ve en las plantas y el estado de cada cuadro. Sirve para decidir cuándo curar. */
export function Monitoreo({ go, preset }: Nav) {
  const ask = useConfirm(), hoy = todayISO()
  const { store } = useData(), fincas = useFincas(), cuadros = useCuadros(), mons = useMonitoreos(), { rows: trampas, map: tmap } = useTrampas()
  const [step, setStep] = useState(0), [cu, setCu] = useState(preset?.fincaId ?? ''), [fecha, setFecha] = useState(hoy), [quien, setQuien] = useState(''), [nota, setNota] = useState('')
  const [lect, setLect] = useState<LectForm[]>([]), [obs, setObs] = useState<ObsPlaga[]>([]), [ob, setOb] = useState<ObsForm>(OBS_VACIA), [fen, setFen] = useState<FenForm[]>([])
  const [editId, setEditId] = useState<string | null>(null), [nuevaTrampa, setNuevaTrampa] = useState(false)
  const [err, setErr] = useState<string | null>(null), [ok, setOk] = useState<{ t: string; finca: string; curar: boolean } | null>(null), saving = useRef(false), formRef = useRef<HTMLElement>(null)
  const finca = fincas.find((f) => f.id === cu), cols = finca?.f.cols ?? 1
  const nombre = (id: string) => fincas.find((f) => f.id === id)?.f.n ?? 'Finca borrada'
  const deFinca = cuadros.filter((c) => c.f.finca_id === cu)
  const esps = [...new Set(deFinca.filter((c) => c.f.estado !== 'vacio' && c.f.esp).map((c) => c.f.esp))]
  const editando = editId ? mons.find((m) => m.id === editId) : undefined
  // Otros monitoreos (sin el que se corrige), para calcular "por semana" respecto de la lectura anterior.
  const otros = useMemo(() => mons.filter((m) => m.id !== editId), [mons, editId])
  const trampasDeFinca = (id: string, incluir: string[] = []) => trampas.filter((t) => t.f.finca_id === id && (t.f.activa !== false || incluir.includes(t.id)))
  const actual = useMemo(() => fenologiaActual(cuadros, mons), [cuadros, mons])

  function armarLecturas(fincaId: string, previas: LectForm[] = []) {
    const ts = trampasDeFinca(fincaId, previas.map((l) => l.t))
    setLect(ts.map((t) => previas.find((l) => l.t === t.id) ?? { t: t.id, n: '', cap: false, piso: false }))
  }
  function armarFen(fincaId: string, previas: FenForm[] = []) {
    const es = [...new Set(cuadros.filter((c) => c.f.finca_id === fincaId && c.f.estado !== 'vacio' && c.f.esp).map((c) => c.f.esp))]
    setFen(es.map((esp) => previas.find((x) => x.esp === esp) ?? { esp, est: '', cuadros: [] }))
  }
  function siguiente() {
    setErr(null); setOk(null)
    if (step === 0) {
      if (!cu) return setErr('Elegí la finca que recorriste.')
      if (!isISO(fecha)) return setErr('Elegí la fecha.')
      if (fecha > hoy) return setErr('La fecha no puede ser futura.')
      if (!editId || lect.length === 0) armarLecturas(cu, lect)
      if (!editId || fen.length === 0) armarFen(cu, fen)
    }
    if (step === 1) { const e = validarLecturas(lect); if (e) return setErr(e) }
    if (step === 2 && (ob.plaga || ob.rev || ob.con)) return setErr('Tocá “Agregar” para sumar la observación que estás cargando, o borrala.')
    if (step === 3 && !lect.some((l) => l.n.trim()) && !obs.length && !fen.some((x) => x.est)) return setErr('No cargaste nada: anotá al menos una trampa, una observación o el estado de un cultivo.')
    setStep(step + 1)
  }
  async function guardar() {
    if (saving.current) return; saving.current = true
    try {
      const l = lecturasDeForm(lect, tmap), f = fenDeForm(fen)
      await store.patch('monitoreo', editId ?? uuidv7(), { fecha, cu, lect: l, obs, fen: f, quien: quien.trim(), nota: nota.trim() })
      const sup = l.filter((x) => { const t = trampas.find((y) => y.id === x.t); if (!t || t.f.umbral == null) return false; const h = historialTrampa(t, otros).filter((y) => y.fecha < fecha).pop(); const s = porSemana(x.n, h ? diffDays(h.fecha, fecha) : t.f.inst ? diffDays(t.f.inst, fecha) : null); return s !== null && s >= t.f.umbral })
      setOk({ t: `Monitoreo ${editId ? 'corregido' : 'guardado'} en ${nombre(cu)}.${sup.length ? ` Ojo: ${sup.length === 1 ? 'una trampa pasó' : `${sup.length} trampas pasaron`} el umbral.` : ''}`, finca: cu, curar: sup.length > 0 })
      limpiar()
    } finally { saving.current = false }
  }
  function limpiar() { setStep(0); setCu(''); setFecha(todayISO()); setQuien(''); setNota(''); setLect([]); setObs([]); setOb(OBS_VACIA); setFen([]); setEditId(null); setErr(null); setNuevaTrampa(false) }
  function editar(m: Row<Mon>) {
    setEditId(m.id); setCu(m.f.cu); setFecha(m.f.fecha); setQuien(m.f.quien ?? ''); setNota(m.f.nota ?? ''); setObs(m.f.obs ?? []); setOb(OBS_VACIA)
    const prevL = (m.f.lect ?? []).map((l) => ({ t: l.t, n: String(l.n), cap: !!l.cap, piso: !!l.piso }))
    const prevF = (m.f.fen ?? []).map((x) => ({ esp: x.esp, est: x.est, cuadros: x.cuadros ?? [] }))
    armarLecturas(m.f.cu, prevL); armarFen(m.f.cu, prevF)
    setErr(null); setOk(null); setStep(0); formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  function agregarObs() {
    const e = validarObs(ob); if (e) return setErr(e)
    setErr(null); setObs([...obs, { plaga: ob.plaga, ...(ob.plaga === 'otra' ? { pn: ob.pn.trim() } : {}), org: ob.org, rev: numero(ob.rev)!, con: numero(ob.con)!, ...(ob.cuadros.length ? { cuadros: ob.cuadros } : {}) }]); setOb(OBS_VACIA)
  }
  /** Capturas por semana de lo que se está cargando, respecto de la lectura anterior a esta fecha. */
  function semanaDe(l: LectForm): { sem: number | null; dias: number | null } {
    const t = trampas.find((x) => x.id === l.t); const v = numero(l.n)
    if (!t || v === undefined) return { sem: null, dias: null }
    const prev = historialTrampa(t, otros).filter((x) => x.fecha < fecha).pop()
    const dias = prev ? diffDays(prev.fecha, fecha) : t.f.inst ? diffDays(t.f.inst, fecha) : null
    return { sem: porSemana(v, dias), dias }
  }
  const hist = [...mons].sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : a.f.fecha > b.f.fecha ? -1 : a.id < b.id ? 1 : -1)).slice(0, 15)
  const activas = trampas.filter((t) => t.f.activa !== false)

  return <div className="page"><h1>Monitoreo de plagas</h1><p className="muted">Anotá lo que cuentan las trampas, lo que ves en las plantas y en qué estado está cada cultivo. Te avisamos cuando una trampa pasa el umbral, así curás cuando hace falta.</p>
    {activas.length > 0 && <EstadoTrampas trampas={activas} mons={mons} hoy={hoy} nombre={nombre} cuadros={cuadros} cols={(id) => fincas.find((f) => f.id === id)?.f.cols ?? 1} />}
    <section className="card" ref={formRef}>{editId && <div className="banner info edicion" role="status"><span>Estás corrigiendo el monitoreo del <strong>{fmtDate(editando?.f.fecha ?? fecha)}</strong>.</span><button className="btn small ghost" onClick={limpiar}>Cancelar corrección</button></div>}
      <h2>{editId ? 'Corregir monitoreo' : 'Cargar una recorrida'}</h2>
      <Steps labels={['¿Dónde?', 'Trampas', 'En las plantas', 'Fenología', 'Confirmar']} step={step} />
      {step === 0 && <><p>¿Qué finca recorriste?</p><div className="chips">{fincas.map((f) => <button key={f.id} className={`chip ${cu === f.id ? 'on' : ''}`} aria-pressed={cu === f.id} disabled={!!editId && f.id !== cu} onClick={() => { setCu(f.id); setLect([]); setFen([]) }}>{f.f.n}</button>)}</div>{!fincas.length && <Empty>Primero cargá una finca en “Fincas”.</Empty>}
        <div className="two"><Field label="Fecha"><input type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} /></Field>
          <Field label="Quién monitoreó (opcional)"><input value={quien} onChange={(e) => setQuien(e.target.value)} maxLength={80} autoComplete="name" /></Field></div></>}
      {step === 1 && <><p>¿Cuántas polillas o moscas había en cada trampa? Contá las nuevas desde la lectura anterior. Dejá vacío lo que no leíste.</p>
        {lect.length ? <ul className="plain">{lect.map((l, i) => { const t = tmap[l.t]; if (!t) return null; const { sem, dias } = semanaDe(l), sup = sem !== null && t.umbral != null && sem >= t.umbral
          return <li key={l.t} className="item"><div className="between"><span><strong>Trampa {t.n}</strong> · {nombrePlaga(t.plaga, t.pn)}{t.cuadro ? <span className="muted"> · {nombresCuadros([t.cuadro], cuadros, cols)}</span> : null}</span>{t.umbral != null && <span className="muted small">Umbral {coma(t.umbral)} por semana</span>}</div>
            <div className="two"><Field label="Capturas"><input inputMode="numeric" aria-label={`Capturas de la trampa ${t.n}`} value={l.n} onChange={(e) => setLect(lect.map((x, j) => (j === i ? { ...x, n: e.target.value } : x)))} placeholder="0" /></Field>
              <div className="field"><span>Cambios</span><label className="check"><input type="checkbox" checked={l.cap} onChange={(e) => setLect(lect.map((x, j) => (j === i ? { ...x, cap: e.target.checked } : x)))} /> Cambié la cápsula</label>
                <label className="check"><input type="checkbox" checked={l.piso} onChange={(e) => setLect(lect.map((x, j) => (j === i ? { ...x, piso: e.target.checked } : x)))} /> Cambié el piso</label></div></div>
            {l.n.trim() && sem !== null && <p className={`small ${sup ? 'note warn' : 'muted'}`}>{dias !== null ? `En ${dias} ${dias === 1 ? 'día' : 'días'}: ` : 'Sin lectura anterior: '}{coma(sem)} por semana.{sup ? ' Pasó el umbral: consultá a tu asesor si hay que curar.' : ''}</p>}</li> })}</ul>
          : <Empty>Esta finca no tiene trampas cargadas. Si no ponés trampas, seguí al paso siguiente.</Empty>}
        {!nuevaTrampa ? <button className="btn small" onClick={() => setNuevaTrampa(true)}>+ Agregar una trampa</button>
          : <div className="detail"><h3>Trampa nueva en {nombre(cu)}</h3><TrampaForm fincaFija={cu} onCancel={() => setNuevaTrampa(false)} onSaved={(id) => { setLect((xs) => [...xs, { t: id, n: '', cap: false, piso: false }]); setNuevaTrampa(false) }} /></div>}</>}
      {step === 2 && <><p>¿Viste plagas, daño o enfermedades en las plantas? Contá cuántos frutos, brotes, hojas o racimos revisaste y cuántos tenían.</p>
        {obs.length > 0 && <ul className="plain">{obs.map((o, i) => <li key={i} className="between"><span>{textoObs(o)}{o.cuadros?.length ? <span className="muted"> · {nombresCuadros(o.cuadros, cuadros, cols)}</span> : null}</span><button className="link bad" onClick={() => setObs(obs.filter((_, j) => j !== i))}>Quitar</button></li>)}</ul>}
        <div className="detail"><div className="two"><Field label="Plaga o enfermedad"><select value={ob.plaga} onChange={(e) => { const k = e.target.value; setOb({ ...ob, plaga: k, org: PLAGAS[k]?.org ?? ob.org }) }}><option value="">Elegí…</option>{plagasPara(esps).map((k) => <option key={k} value={k}>{PLAGAS[k].n}</option>)}</select></Field>
          {ob.plaga === 'otra' && <Field label="¿Cuál?"><input value={ob.pn} onChange={(e) => setOb({ ...ob, pn: e.target.value })} maxLength={60} /></Field>}
          <Field label="Qué revisaste"><select value={ob.org} onChange={(e) => setOb({ ...ob, org: e.target.value as OrganoObs })}>{(Object.keys(ORGANOS) as OrganoObs[]).map((k) => <option key={k} value={k}>{ORGANOS[k][1][0].toUpperCase() + ORGANOS[k][1].slice(1)}</option>)}</select></Field>
          <Field label={`Cuántos ${ORGANOS[ob.org][1]} revisaste`}><input inputMode="numeric" value={ob.rev} onChange={(e) => setOb({ ...ob, rev: e.target.value })} placeholder="Ej.: 100" /></Field>
          <Field label="Cuántos tenían la plaga o daño"><input inputMode="numeric" value={ob.con} onChange={(e) => setOb({ ...ob, con: e.target.value })} placeholder="0" /></Field></div>
          {ob.plaga && PLAGAS[ob.plaga]?.nota && <p className="muted small">{PLAGAS[ob.plaga].nota}</p>}
          {ob.rev && ob.con && numero(ob.rev) && numero(ob.con) !== undefined && <p className="small">Da {coma(pctObs({ rev: numero(ob.rev)!, con: numero(ob.con)! }))} %.</p>}
          {deFinca.length > 0 && <CuadroPicker titulo="Cuadros donde lo viste" cuadros={deFinca} cols={cols} sel={ob.cuadros} onChange={(sel) => setOb({ ...ob, cuadros: sel })} />}
          <div className="quick"><button className="btn small primary" onClick={agregarObs}>Agregar</button>{(ob.plaga || ob.rev || ob.con) && <button className="btn small ghost" onClick={() => setOb(OBS_VACIA)}>Borrar</button>}</div></div>
        {!obs.length && <p className="muted small">Si no miraste las plantas, seguí al paso siguiente.</p>}</>}
      {step === 3 && <><p>¿En qué estado están las plantas? Elegí el estado de la mayoría. Si algún cuadro va adelantado o atrasado, cargalo aparte otro día o elegí solo esos cuadros.</p>
        {fen.length ? fen.map((x, i) => { const { escala, estados } = escalaDe(x.esp), qs = deFinca.filter((c) => c.f.esp === x.esp), ult = qs.map((c) => actual[c.id]).filter(Boolean).sort((a, b) => (a!.fecha < b!.fecha ? 1 : -1))[0]
          return <div key={x.esp} className="item"><div className="between"><strong>{ESP[x.esp]?.n ?? x.esp}</strong><span className="muted small">Escala {escala}</span></div>
            <Field label="Estado"><select value={x.est} onChange={(e) => setFen(fen.map((y, j) => (j === i ? { ...y, est: e.target.value } : y)))}><option value="">No lo miré</option>{estados.map((s) => <option key={s.k} value={s.k}>{s.n}</option>)}</select></Field>
            {ult && <p className="muted small">Último cargado: {ult.et} ({fmtDate(ult.fecha)}).</p>}
            {x.est && qs.length > 1 && <CuadroPicker titulo={`Cuadros de ${ESP[x.esp]?.n ?? x.esp} en ese estado`} cuadros={qs} cols={cols} sel={x.cuadros} onChange={(sel) => setFen(fen.map((y, j) => (j === i ? { ...y, cuadros: sel } : y)))} />}</div> })
          : <Empty>Esta finca no tiene cuadros con cultivo. Cargalos en “Fincas” para anotar la fenología.</Empty>}</>}
      {step === 4 && <><h2>Revisá antes de guardar</h2><p>Recorrida del <strong>{fmtDate(fecha)}</strong> en <strong>{nombre(cu)}</strong>{quien.trim() ? `, por ${quien.trim()}` : ''}:</p>
        <ul className="plain">{lect.filter((l) => l.n.trim()).map((l) => { const t = tmap[l.t], { sem } = semanaDe(l), sup = sem !== null && t?.umbral != null && sem >= t.umbral
          return <li key={l.t}>Trampa {t?.n} ({nombrePlaga(t?.plaga ?? '', t?.pn)}): <strong>{l.n}</strong> {sem !== null && <span className="muted">· {coma(sem)} por semana</span>} {sup && <Pill k="warn">Pasó el umbral</Pill>}{l.cap ? ' · cápsula nueva' : ''}{l.piso ? ' · piso nuevo' : ''}</li> })}
          {obs.map((o, i) => <li key={`o${i}`}>{textoObs(o)}{o.cuadros?.length ? ` · ${nombresCuadros(o.cuadros, cuadros, cols)}` : ''}</li>)}
          {fen.filter((x) => x.est).map((x) => <li key={x.esp}>{ESP[x.esp]?.n}: {escalaDe(x.esp).estados.find((s) => s.k === x.est)?.n}{x.cuadros.length ? ` · ${nombresCuadros(x.cuadros, cuadros, cols)}` : ''}</li>)}</ul>
        <Field label="Nota (opcional)"><input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} /></Field></>}
      {err && <p className="err" role="alert">{err}</p>}{ok && <p className="ok" role="status">{ok.t} {ok.curar ? <button className="link" onClick={() => go('curacion', { fincaId: ok.finca })}>Ir a Curación</button> : <button className="link" onClick={() => go('inicio')}>Ver Inicio</button>}</p>}
      <div className="quick">{step > 0 && <button className="btn" onClick={() => { setErr(null); setStep(step - 1) }}>Anterior</button>}{step < 4 ? <button className="btn primary" onClick={siguiente}>Siguiente</button> : <button className="btn primary" onClick={() => void guardar()}>{editId ? 'Guardar corrección' : 'Guardar monitoreo'}</button>}</div></section>
    <Fenologia fincas={fincas} cuadros={cuadros} actual={actual} />
    <section className="card"><h2>Últimos monitoreos</h2>{hist.length ? <ul className="plain">{hist.map((m) => <li key={m.id} className={`between ${m.id === editId ? 'editando' : ''}`}><span><strong>{fmtDate(m.f.fecha)}</strong> · {nombre(m.f.cu)} · {resumenMonitoreo(m.f)}<span className="muted">{m.f.lect?.length ? ` · ${m.f.lect.map((l) => `${l.g?.n ?? tmap[l.t]?.n ?? '—'}: ${l.n}`).join(', ')}` : ''}{m.f.obs?.length ? ` · ${m.f.obs.map(textoObs).join(' · ')}` : ''}{m.f.fen?.length ? ` · ${m.f.fen.map((x) => `${ESP[x.esp]?.n ?? x.esp} ${x.et}`).join(', ')}` : ''}{m.f.quien ? ` · ${m.f.quien}` : ''}</span></span>
      <span className="acciones"><button className="link" aria-label={`Editar el monitoreo del ${fmtDate(m.f.fecha)}`} onClick={() => editar(m)}>Editar</button><button className="link bad" onClick={async () => { if (await ask({ title: '¿Anular este monitoreo?', body: 'Deja de figurar en el cuaderno de campo y en el estado de las trampas.', ok: 'Anular', danger: true })) { if (m.id === editId) limpiar(); void store.remove('monitoreo', m.id) } }}>Anular</button></span></li>)}</ul> : <Empty>Todavía no cargaste monitoreos.</Empty>}</section>
    <MisTrampas />
    <p className="muted small">Los umbrales son orientativos (INIA; ISCAMEN para el uso de las trampas): definilos con tu ingeniero agrónomo, sobre todo si usás confusión sexual. Las fechas de curación de carpocapsa, grafolita y polilla de la vid las da el ISCAMEN en sus alertas.</p></div>
}

/** Cómo viene cada trampa: última lectura, por semana contra el umbral, cápsula y piso. */
function EstadoTrampas({ trampas, mons, hoy, nombre, cuadros, cols }: { trampas: Row<Trampa>[]; mons: Row<Mon>[]; hoy: string; nombre(id: string): string; cuadros: Parameters<typeof nombresCuadros>[1]; cols(id: string): number }) {
  const filas = trampas.map((t) => ({ t, e: estadoTrampa(t, mons, hoy) })).sort((a, b) => Number(b.e.supera) - Number(a.e.supera) || nombre(a.t.f.finca_id).localeCompare(nombre(b.t.f.finca_id)) || a.t.f.n.localeCompare(b.t.f.n))
  return <section className="card"><h2>Cómo vienen las trampas</h2><ul className="plain">{filas.map(({ t, e }) => <li key={t.id} className="between"><span><strong>{t.f.n}</strong> · {nombrePlaga(t.f.plaga, t.f.pn)} · {nombre(t.f.finca_id)}{t.f.cuadro ? ` (${nombresCuadros([t.f.cuadro], cuadros, cols(t.f.finca_id))})` : ''}
    <span className="muted small"> · {e.ultima ? `${fmtDate(e.ultima.fecha)}: ${e.ultima.n} (${coma(e.ultima.sem)} por semana)` : 'sin lecturas'}{e.umbral !== null ? ` · umbral ${coma(e.umbral)}` : ''}{e.capVence ? ` · cápsula hasta el ${fmtDate(e.capVence)}` : ''}</span></span>
    <span className="acciones">{e.supera && <Pill k="warn">Pasó el umbral</Pill>}{e.capVencida && <Pill k="neutral">Cambiar cápsula</Pill>}{e.pisoLleno && <Pill k="neutral">Cambiar piso</Pill>}{!e.supera && !e.capVencida && !e.pisoLleno && e.sinLeer !== null && e.sinLeer > 7 && <Pill k="neutral">Hace {e.sinLeer} días sin leer</Pill>}</span></li>)}</ul></section>
}

/** Último estado fenológico de cada cuadro, agrupado por finca. */
function Fenologia({ fincas, cuadros, actual }: { fincas: ReturnType<typeof useFincas>; cuadros: ReturnType<typeof useCuadros>; actual: ReturnType<typeof fenologiaActual> }) {
  const conDato = fincas.filter((f) => cuadros.some((c) => c.f.finca_id === f.id && actual[c.id]))
  if (!conDato.length) return null
  return <section className="card"><h2>En qué estado está cada cuadro</h2>{conDato.map((f) => { const qs = cuadros.filter((c) => c.f.finca_id === f.id && actual[c.id])
    const grupos: Record<string, string[]> = {}; for (const c of qs) { const a = actual[c.id]; (grupos[`${a.esp}|${a.et}|${a.fecha}`] ??= []).push(c.id) }
    return <div key={f.id}><h3>{f.f.n}</h3><ul className="plain">{Object.entries(grupos).map(([k, ids]) => { const [esp, et, fecha] = k.split('|')
      return <li key={k}><strong>{ESP[esp]?.n ?? esp}</strong> · {et} <span className="muted">· {nombresCuadros(ids, cuadros, f.f.cols)} · {fmtDate(fecha)}</span></li> })}</ul></div> })}</section>
}

function MisTrampas() {
  const ask = useConfirm(), { store } = useData(), { rows } = useTrampas(), fincas = useFincas(), [editId, setEditId] = useState<string | null>(null), [verLevantadas, setVerLevantadas] = useState(false)
  const nombre = (id: string) => fincas.find((f) => f.id === id)?.f.n ?? 'Finca borrada'
  const lista = rows.filter((t) => verLevantadas || t.f.activa !== false).sort((a, b) => nombre(a.f.finca_id).localeCompare(nombre(b.f.finca_id)) || a.f.n.localeCompare(b.f.n))
  const editando = rows.find((t) => t.id === editId)
  return <details className="card"><summary><strong>Mis trampas ({rows.filter((t) => t.f.activa !== false).length})</strong></summary>
    <p className="muted small">El ISCAMEN recomienda una trampa de feromona cada 5 ha, y al menos dos por finca separadas 100 m, lejos de casas y galpones, en el tercio superior de la planta. Leelas dos veces por semana.</p>
    <ul className="plain">{lista.map((t) => <li key={t.id} className="between"><span><strong>{t.f.n}</strong> · {nombrePlaga(t.f.plaga, t.f.pn)} · {nombre(t.f.finca_id)}<span className="muted small">{t.f.inst ? ` · colocada el ${fmtDate(t.f.inst)}` : ''}{t.f.umbral != null ? ` · umbral ${coma(t.f.umbral)}/semana` : ''}{t.f.capDias ? ` · cápsula de ${t.f.capDias} días` : ''}{t.f.activa === false ? ' · levantada' : ''}</span></span>
      <span className="acciones"><button className="link" onClick={() => setEditId(t.id)}>Editar</button>
        {t.f.activa === false ? <button className="link" onClick={() => void store.patch('trampa', t.id, { activa: true })}>Volver a poner</button>
          : <button className="link" onClick={async () => { if (await ask({ title: `¿Levantar la trampa ${t.f.n}?`, body: 'Deja de aparecer para cargar lecturas. Sus lecturas quedan en el cuaderno de campo.', ok: 'Levantar' })) void store.patch('trampa', t.id, { activa: false }) }}>Levantar</button>}
        <button className="link bad" onClick={async () => { if (await ask({ title: `¿Quitar la trampa ${t.f.n}?`, body: 'Las lecturas ya cargadas quedan en el cuaderno con su nombre.', ok: 'Quitar', danger: true })) { if (editId === t.id) setEditId(null); void store.remove('trampa', t.id) } }}>Quitar</button></span></li>)}</ul>
    {rows.some((t) => t.f.activa === false) && <button className="link" onClick={() => setVerLevantadas(!verLevantadas)}>{verLevantadas ? 'Ocultar las levantadas' : 'Ver también las levantadas'}</button>}
    {editando ? <><h3>Corregir la trampa {editando.f.n}</h3><TrampaForm key={editando.id} editar={editando} onCancel={() => setEditId(null)} onSaved={() => setEditId(null)} /></>
      : <><h3>Agregar trampa</h3><TrampaForm /></>}
  </details>
}

/** Cargar o corregir una trampa. Al elegir la plaga se propone el umbral de referencia (si hay). */
export function TrampaForm({ fincaFija, editar, onSaved, onCancel }: { fincaFija?: string; editar?: Row<Trampa>; onSaved?(id: string): void; onCancel?(): void }) {
  const { store } = useData(), fincas = useFincas(), cuadros = useCuadros(), { rows } = useTrampas(), hoy = todayISO()
  const inicial = editar ? formDeTrampa(editar.f) : formTrampaVacio(fincaFija ?? '', hoy)
  const [f, setF] = useState<FormTrampa & { finca: string }>(inicial), [err, setErr] = useState<string | null>(null), saving = useRef(false)
  const set = (k: keyof (FormTrampa & { finca: string }), v: string) => setF((x) => ({ ...x, [k]: v }))
  const qs = cuadros.filter((c) => c.f.finca_id === f.finca), cols = fincas.find((x) => x.id === f.finca)?.f.cols ?? 1
  const esps = [...new Set(qs.map((c) => c.f.esp).filter(Boolean))], info = PLAGAS[f.plaga]
  const nombreSug = f.finca ? proximoNombre(rows, f.finca) : 'T1'
  async function guardar() {
    if (saving.current) return
    const r = trampaDeForm({ ...f, n: f.n.trim() || nombreSug }, hoy); if ('error' in r) return setErr(r.error)
    setErr(null); saving.current = true
    try {
      const id = editar?.id ?? uuidv7(), t = editar ? { ...r.ok, activa: editar.f.activa !== false } : r.ok
      await store.patch('trampa', id, t as unknown as Record<string, unknown>)
      if (!editar) setF(formTrampaVacio(fincaFija ?? f.finca, hoy))
      onSaved?.(id)
    } finally { saving.current = false }
  }
  return <div className="prod-form"><div className="two">
    {!fincaFija && <Field label="Finca"><select value={f.finca} disabled={!!editar} onChange={(e) => setF({ ...f, finca: e.target.value, cuadro: '' })}><option value="">Elegí…</option>{fincas.map((x) => <option key={x.id} value={x.id}>{x.f.n}</option>)}</select></Field>}
    <Field label="Plaga"><select value={f.plaga} onChange={(e) => { const k = e.target.value; setF({ ...f, plaga: k, umbral: f.umbral || (PLAGAS[k]?.umbral != null ? String(PLAGAS[k].umbral) : '') }) }}><option value="">Elegí…</option>{plagasPara(esps, true).map((k) => <option key={k} value={k}>{PLAGAS[k].n}{PLAGAS[k].cient ? ` (${PLAGAS[k].cient})` : ''}</option>)}<option value="otra">Otra plaga</option></select></Field>
    {f.plaga === 'otra' && <Field label="¿Cuál?"><input value={f.pn} onChange={(e) => set('pn', e.target.value)} maxLength={60} /></Field>}
    <Field label="Nombre o número"><input value={f.n} onChange={(e) => set('n', e.target.value)} maxLength={40} placeholder={nombreSug} /></Field>
    {qs.length > 0 && <Field label="Cuadro (opcional)"><select value={f.cuadro} onChange={(e) => set('cuadro', e.target.value)}><option value="">Sin cuadro</option>{qs.map((c) => <option key={c.id} value={c.id}>{nombresCuadros([c.id], cuadros, cols)} · {ESP[c.f.esp]?.n ?? ''} {c.f.var}</option>)}</select></Field>}
    <Field label="Fecha de colocación"><input type="date" value={f.inst} max={hoy} onChange={(e) => set('inst', e.target.value)} /></Field>
    <Field label="Umbral (capturas por semana, opcional)"><input inputMode="decimal" value={f.umbral} onChange={(e) => set('umbral', e.target.value)} placeholder="Sin umbral" /></Field>
    <Field label="Cuánto dura la cápsula (días, opcional)"><input inputMode="numeric" value={f.capDias} onChange={(e) => set('capDias', e.target.value)} placeholder="Lo dice el envase" /></Field>
    <Field label="Nota (opcional)"><input value={f.nota} onChange={(e) => set('nota', e.target.value)} maxLength={120} placeholder="Ej.: hilera 12, planta 30" /></Field></div>
    {info?.nota && <p className="muted small">{info.nota}</p>}
    {f.capDias && f.inst && numero(f.capDias) ? <p className="muted small">La cápsula vence el {fmtDate(addDays(f.inst, numero(f.capDias)!))}: te avisamos en Inicio.</p> : null}
    {err && <p className="err" role="alert">{err}</p>}
    <div className="quick"><button className="btn small primary" onClick={() => void guardar()}>{editar ? 'Guardar corrección' : 'Agregar trampa'}</button>{onCancel && <button className="btn small ghost" onClick={onCancel}>Cancelar</button>}</div></div>
}
