import { useEffect, useRef, useState } from 'react'
import { useData } from '../DataProvider'
import { useConfirm } from '../../ui/Dialog'
import { useCosechas, useCuadrillas, useCuadros, useCuras, useFincas, useProductos, type Nav } from '../hooks'
import { chequeoCosecha, cuadrosEnCarencia } from '../../domain/carencia'
import { fmtDate, isISO, todayISO } from '../../domain/dates'
import { DEST, type Cosecha as Cos, type Dest } from '../../domain/types'
import type { Row } from '../../domain/carencia'
import { uuidv7 } from '../../lib/ids'
import { HistorialRegistro } from '../historial'
import { CuadroPicker, Empty, Field, Steps, nombresCuadros } from '../ui'

export function Cosecha({ preset }: Nav) {
  const ask = useConfirm(), cuads = useCuadrillas(), [cuadrilla, setCuadrilla] = useState('')
  const { store } = useData(), fincas = useFincas(), cuadros = useCuadros(), curas = useCuras(), cos = useCosechas(), { map } = useProductos()
  const [qs, setQs] = useState<string[]>([])   // cuadros de donde sale la fruta; vacío = toda la finca
  const [step, setStep] = useState(0), [cu, setCu] = useState(preset?.fincaId ?? ''), [fecha, setFecha] = useState(todayISO()), [dest, setDest] = useState<Dest | ''>('')
  const [editId, setEditId] = useState<string | null>(null), formRef = useRef<HTMLElement>(null)   // la cosecha que se está corrigiendo; null = nueva
  const last = [...cos].sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : -1))[0]
  const [n, setN] = useState('10'), [kg, setKg] = useState(last ? String(last.f.kgBin) : '400'), saving = useRef(false), kgTouched = useRef(false), [motivo, setMotivo] = useState(''), [err, setErr] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null)
  useEffect(() => { if (last && !kgTouched.current) setKg(String(last.f.kgBin)) }, [last?.id])   // la lista llega después del primer render
  const finca = fincas.find((f) => f.id === cu), d: Dest = (dest || finca?.f.dest || 'mercado_interno') as Dest
  const chk = cu ? chequeoCosecha(cu, d, fecha, curas, map, qs.length ? qs : undefined) : null
  const deFinca = cuadros.filter((c) => c.f.finca_id === cu), cols = finca?.f.cols ?? 1
  const donde = qs.length ? nombresCuadros(qs, cuadros, cols) : null
  const sujeto = donde ? (qs.length === 1 ? 'este cuadro' : 'estos cuadros') : 'esta finca'
  function siguiente() {
    setErr(null)
    if (step === 0 && !cu) return setErr('Elegí la finca.')
    if (step === 1) {
      if (!isISO(fecha) || fecha > todayISO()) return setErr('La fecha de cosecha no puede ser futura.')
      if (!Number.isInteger(Number(n)) || Number(n) < 1 || Number(n) > 5000) return setErr('La cantidad de bines debe ser un número entero entre 1 y 5000.')
      if (!(Number(kg.replace(',', '.')) > 0) || Number(kg.replace(',', '.')) > 5000) return setErr('Los kilos por bin deben ser un número mayor que 0.')
    }
    setStep(step + 1)
  }
  async function guardar() {
    if (chk?.dentro && motivo.trim().length < 5) return setErr(`${sujeto[0].toUpperCase()}${sujeto.slice(1)} ${qs.length > 1 ? 'siguen' : 'sigue'} en carencia. Para cosechar igual, explicá el motivo (queda registrado).`)
    if (saving.current) return; saving.current = true
    try {
    // Al corregir se mandan todos los campos: `cuadros: []` vuelve a "toda la finca". La carencia se vuelve a chequear con los datos corregidos.
    await store.patch('cosecha', editId ?? uuidv7(), { cu, fecha, dest: d, n: Number(n), kgBin: Number(kg.replace(',', '.')), carencia: chk?.dentro ? { motivo: motivo.trim(), libre: chk.L!.fecha } : null, cuadrilla: cuadrilla || null, ...(qs.length || editId ? { cuadros: qs } : {}) })
    setOk(`Cosecha ${editId ? 'corregida' : 'guardada'}: ${Number(n)} bines, ${(Number(n) * Number(kg.replace(',', '.'))).toLocaleString('es-AR')} kg.`); setStep(0); setMotivo(''); setErr(null)
    if (editId) { setEditId(null); setFecha(todayISO()); setDest(''); setCuadrilla('') }
    } finally { saving.current = false }
  }
  function cancelar() { setEditId(null); setStep(0); setMotivo(''); setErr(null); setFecha(todayISO()); setDest(''); setCuadrilla(''); setQs([]) }
  /** Carga una cosecha ya guardada en el asistente para corregirla. */
  function editar(c: Row<Cos>) {
    setEditId(c.id); setCu(c.f.cu); setQs(c.f.cuadros ?? []); setFecha(c.f.fecha); setDest(c.f.dest); setN(String(c.f.n)); kgTouched.current = true; setKg(String(c.f.kgBin))
    setCuadrilla(c.f.cuadrilla ?? ''); setMotivo(c.f.carencia?.motivo ?? ''); setErr(null); setOk(null); setStep(0)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const editando = editId ? cos.find((c) => c.id === editId) : undefined
  const [verHist, setVerHist] = useState<string | null>(null)
  const hist = [...cos].sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : -1)).slice(0, 15)
  return <div className="page"><h1>Cargar cosecha</h1><p className="muted">Anotá cuántos bines sacaste. Si la finca sigue en carencia, te avisamos antes de guardar.</p>
    <section className="card" ref={formRef}>{editId && <div className="banner info edicion" role="status"><span>Estás corrigiendo la cosecha del <strong>{fmtDate(editando?.f.fecha ?? fecha)}</strong>. Al guardar se vuelve a revisar la carencia.</span><button className="btn small ghost" onClick={cancelar}>Cancelar corrección</button></div>}<Steps labels={['¿De dónde?', 'Bines y kilos', 'Confirmar']} step={step} />
      {step === 0 && <><div className="chips">{fincas.map((f) => <button key={f.id} className={`chip ${cu === f.id ? 'on' : ''}`} aria-pressed={cu === f.id} onClick={() => { if (f.id !== cu) setQs([]); setCu(f.id) }}>{f.f.n}</button>)}</div>{!fincas.length && <Empty>Primero cargá una finca en “Fincas”.</Empty>}
        {cu && deFinca.length > 0 && <><h3>¿De toda la finca o de algunos cuadros?</h3><CuadroPicker key={cu} titulo={`Cuadros cosechados en ${finca?.f.n ?? ''}`} cuadros={deFinca} cols={cols} sel={qs} onChange={setQs}
          enCarencia={cuadrosEnCarencia(cu, d, deFinca.map((c) => c.id), curas, map, todayISO())} /></>}</>}
      {step === 1 && <>{cuads.length > 0 && <Field label="Cuadrilla (opcional)"><select value={cuadrilla} onChange={(e) => setCuadrilla(e.target.value)}><option value="">Sin cuadrilla</option>{cuads.filter((q) => q.f.activa || q.id === cuadrilla).map((q) => <option key={q.id} value={q.id}>{q.f.n}</option>)}</select></Field>}<div className="two"><Field label="Fecha"><input type="date" max={todayISO()} value={fecha} onChange={(e) => setFecha(e.target.value)} /></Field><Field label="Destino"><select value={dest || finca?.f.dest} onChange={(e) => setDest(e.target.value as Dest)}>{Object.entries(DEST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Bines cosechados"><input inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} /></Field><Field label="Kilos por bin"><input inputMode="decimal" value={kg} onChange={(e) => { kgTouched.current = true; setKg(e.target.value) }} /></Field></div>
        {last && <p className="muted small">Ya vienen cargados los kilos por bin de tu última cosecha.</p>}</>}
      {step === 2 && <><h2>Revisá antes de guardar</h2><p><strong>{finca?.f.n}</strong>{donde && ` (${donde})`} · {fmtDate(fecha)} · {DEST[d]} · {n} bines × {kg} kg = <strong>{(Number(n) * Number(kg.replace(',', '.'))).toLocaleString('es-AR')} kg</strong></p>
        {chk?.dentro ? <div className="banner warn" role="alert"><strong>Atención: {sujeto} {qs.length > 1 ? 'están' : 'está'} en carencia hasta el {fmtDate(chk.L!.fecha)}</strong> ({chk.L!.producto}). Cosechar ahora puede hacer rechazar la fruta.<Field label="Si igual cosechás, ¿por qué?"><input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} /></Field></div> : <p className="ok">{donde ? (qs.length > 1 ? 'Los cuadros elegidos están libres' : 'El cuadro elegido está libre') : 'La finca está libre'}: no hay carencia vigente.</p>}</>}
      {err && <p className="err" role="alert">{err}</p>}{ok && <p className="ok" role="status">{ok}</p>}
      <div className="quick">{step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Anterior</button>}{step < 2 ? <button className="btn primary" onClick={siguiente}>Siguiente</button> : <button className="btn primary" onClick={() => void guardar()}>{editId ? 'Guardar corrección' : 'Guardar cosecha'}</button>}</div></section>
    <section className="card"><h2>Últimas cosechas</h2>{hist.length ? <ul className="plain">{hist.map((c) => <li key={c.id} className={`between con-hist ${c.id === editId ? 'editando' : ''}`}><span><strong>{fmtDate(c.f.fecha)}</strong> · {fincas.find((f) => f.id === c.f.cu)?.f.n ?? '—'}{c.f.cuadros?.length ? ` (${nombresCuadros(c.f.cuadros, cuadros, fincas.find((f) => f.id === c.f.cu)?.f.cols ?? 1)})` : ''} · {c.f.n} bines · {(c.f.n * c.f.kgBin).toLocaleString('es-AR')} kg{c.f.carencia && <span className="tagw"> · en carencia</span>}</span><span className="acciones"><button className="link" aria-label={`Editar la cosecha del ${fmtDate(c.f.fecha)}`} onClick={() => editar(c)}>Editar</button><button className="link" aria-expanded={verHist === c.id} onClick={() => setVerHist(verHist === c.id ? null : c.id)}>Cambios</button><button className="link bad" onClick={async () => { if (await ask({ title: '¿Anular esta cosecha?', body: 'Deja de contar en los kilos y reportes. Esta acción queda registrada.', ok: 'Anular', danger: true })) { if (c.id === editId) cancelar(); void store.remove('cosecha', c.id) } }}>Anular</button></span>{verHist === c.id && <HistorialRegistro id={c.id} nombres={{ producto: (id) => map[id]?.n, finca: (id) => fincas.find((f) => f.id === id)?.f.n, cuadros: (ids) => nombresCuadros(ids, cuadros, fincas.find((f) => f.id === c.f.cu)?.f.cols ?? 1), cuadrilla: (id) => cuads.find((q) => q.id === id)?.f.n }} />}</li>)}</ul> : <Empty>Todavía no cargaste cosechas.</Empty>}</section></div>
}
