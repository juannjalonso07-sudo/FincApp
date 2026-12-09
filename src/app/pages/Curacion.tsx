import { useRef, useState } from 'react'
import { useData } from '../DataProvider'
import { useConfirm } from '../../ui/Dialog'
import { useCuadros, useCuras, useFincas, useProductos, type Nav } from '../hooks'
import { cuadrosDeCura, cuadrosEnCarencia, curasConSimulada, diasCarencia, itemsDeCura, libreDe, type ItemEnEdicion, type Row } from '../../domain/carencia'
import { addDays, fmtDate, todayISO, isISO } from '../../domain/dates'
import { PRODUCTOS_EJEMPLO } from '../../domain/ejemplos'
import type { Curacion as Cura } from '../../domain/types'
import { uuidv7 } from '../../lib/ids'
import { CuadroPicker, Empty, Field, Steps, nombresCuadros } from '../ui'
import { ProductoFoto, ProductoForm } from '../productos'

export function Curacion({ go, preset }: Nav) {
  const ask = useConfirm()
  const { store } = useData(), fincas = useFincas(), cuadros = useCuadros(), curas = useCuras(), { rows: prods, map } = useProductos()
  const [cq, setCq] = useState<Record<string, string[]>>({})   // por finca, los cuadros elegidos; sin entrada = toda la finca
  const [step, setStep] = useState(0), [cu, setCu] = useState<string[]>(preset?.fincaId ? [preset.fincaId] : []), [fecha, setFecha] = useState(todayISO())
  const saving = useRef(false), formRef = useRef<HTMLElement>(null)
  const [editId, setEditId] = useState<string | null>(null)   // la cura que se está corrigiendo; null = cura nueva
  const [items, setItems] = useState<ItemEnEdicion[]>([]), [nuevo, setNuevo] = useState(false), [nota, setNota] = useState(''), [err, setErr] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null)
  const dest = (id: string) => fincas.find((f) => f.id === id)?.f.dest ?? 'mercado_interno'
  const cols = (id: string) => fincas.find((f) => f.id === id)?.f.cols ?? 1
  const deFinca = (id: string) => cuadros.filter((c) => c.f.finca_id === id)
  const hoy = todayISO()
  /** Solo las fincas elegidas que tienen algunos cuadros marcados. */
  const cuadrosAGuardar = Object.fromEntries(cu.filter((id) => cq[id]?.length).map((id) => [id, cq[id]]))
  const toggleFinca = (id: string) => {
    if (cu.includes(id)) { setCu(cu.filter((x) => x !== id)); const { [id]: _, ...rest } = cq; setCq(rest) } else setCu([...cu, id])
  }

  const resumen = cu.map((id) => {
    const sel = cq[id]?.length ? cq[id] : undefined
    const sim = libreDe(id, dest(id), curasConSimulada(curas, { fecha, cu: [id], items: items.map((i) => ({ p: i.p, dosis: Number(i.dosis.replace(',', '.')) || 0, ...(i.car ? { car: i.car } : {}) })), nota: '', ...(sel ? { cuadros: { [id]: sel } } : {}) }, editId), map, undefined, sel)
    return { id, nombre: fincas.find((f) => f.id === id)?.f.n ?? '', donde: sel ? nombresCuadros(sel, cuadros, cols(id)) : 'toda la finca', libre: sim?.fecha ?? fecha }
  })
  function siguiente() {
    setErr(null)
    if (step === 0 && !cu.length) return setErr('Elegí al menos una finca.')
    if (step === 1) {
      if (!isISO(fecha)) return setErr('Elegí la fecha de la aplicación.')
      if (fecha > todayISO()) return setErr('La fecha no puede ser futura. Para algo a futuro usá “Tareas”.')
      if (!items.length) return setErr('Agregá al menos un producto.')
      if (items.some((i) => !(Number(i.dosis.replace(',', '.')) > 0))) return setErr('Revisá las dosis: deben ser números mayores que 0.')
    }
    setStep(step + 1)
  }
  async function guardar() {
    if (saving.current) return; saving.current = true
    try {
    const its = itemsDeCura(items, map)
    const parcial = Object.keys(cuadrosAGuardar).length > 0
    // Al corregir se mandan todos los campos: `cuadros: {}` vuelve a "toda la finca" (un patch no puede sacar un campo).
    await store.patch('curacion', editId ?? uuidv7(), { fecha, cu, items: its, nota: nota.trim(), ...(parcial || editId ? { cuadros: cuadrosAGuardar } : {}) })
    const nq = Object.values(cuadrosAGuardar).reduce((s, l) => s + l.length, 0), verbo = editId ? 'corregida' : 'guardada'
    setOk(parcial && cu.length === 1 ? `Cura ${verbo} en ${nq} ${nq === 1 ? 'cuadro' : 'cuadros'} de ${resumen[0].nombre}.` : `Cura ${verbo} en ${cu.length} ${cu.length === 1 ? 'finca' : 'fincas'}${parcial ? ' (en algunas, solo los cuadros elegidos)' : ''}.`)
    limpiar()
    } finally { saving.current = false }
  }
  function limpiar() { setStep(0); setCu([]); setCq({}); setItems([]); setNota(''); setNuevo(false); setFecha(todayISO()); setEditId(null); setErr(null) }
  /** Carga una cura ya guardada en el asistente para corregirla. */
  function editar(c: Row<Cura>) {
    setEditId(c.id); setCu([...c.f.cu]); setCq(Object.fromEntries(Object.entries(c.f.cuadros ?? {}).filter(([id, l]) => c.f.cu.includes(id) && l.length)))
    setFecha(c.f.fecha); setNota(c.f.nota ?? ''); setNuevo(false); setErr(null); setOk(null); setStep(0)
    setItems(c.f.items.map((i) => ({ p: i.p, dosis: String(i.dosis), plaga: i.plaga ?? '', ...(i.car ? { car: i.car } : {}) })))
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const dondeCura = (c: Cura) => c.cu.map((id) => { const n = fincas.find((f) => f.id === id)?.f.n ?? '—', sel = cuadrosDeCura(c, id); return sel ? `${n} (${nombresCuadros(sel, cuadros, cols(id))})` : n }).join(', ')
  const hist = [...curas].sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : -1)).slice(0, 15)

  const editando = editId ? curas.find((c) => c.id === editId) : undefined
  return <div className="page"><h1>Registrar cura</h1><p className="muted">Anotá qué aplicaste y dónde. La app calcula sola cuándo podés volver a cosechar.</p>
    {!prods.length && !editId ? <ProductosVacio /> : <section className="card" ref={formRef}>{editId && <div className="banner info edicion" role="status"><span>Estás corrigiendo la cura del <strong>{fmtDate(editando?.f.fecha ?? fecha)}</strong>. Al guardar se recalcula la carencia.</span><button className="btn small ghost" onClick={limpiar}>Cancelar corrección</button></div>}<Steps labels={['¿Dónde?', '¿Qué aplicaste?', 'Confirmar']} step={step} />
      {step === 0 && <><p>¿En qué fincas aplicaste?</p><div className="chips">{fincas.map((f) => <button key={f.id} className={`chip ${cu.includes(f.id) ? 'on' : ''}`} aria-pressed={cu.includes(f.id)} onClick={() => toggleFinca(f.id)}>{f.f.n}</button>)}</div>{!fincas.length && <Empty>Primero cargá una finca en “Fincas”.</Empty>}
        {cu.map((id) => { const qs = deFinca(id); if (!qs.length) return null
          return <div key={id}><h3>{fincas.find((f) => f.id === id)?.f.n}: ¿toda la finca o algunos cuadros?</h3>
            <CuadroPicker titulo={`Cuadros curados en ${fincas.find((f) => f.id === id)?.f.n}`} cuadros={qs} cols={cols(id)} sel={cq[id] ?? []} onChange={(sel) => setCq({ ...cq, [id]: sel })}
              enCarencia={cuadrosEnCarencia(id, dest(id), qs.map((c) => c.id), curas, map, hoy)} /></div> })}</>}
      {step === 1 && <><Field label="Fecha de la aplicación"><input type="date" value={fecha} max={todayISO()} onChange={(e) => setFecha(e.target.value)} /></Field>
        {items.map((it, i) => { const p = map[it.p]; const set = (k: 'dosis' | 'plaga', v: string) => setItems(items.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
          return <div key={i} className="item cura-item"><ProductoFoto p={p} /><div className="cura-item-cuerpo"><div className="between"><strong>{p?.n ?? it.car?.n ?? 'Producto quitado'}</strong><button className="link bad" onClick={() => setItems(items.filter((_, j) => j !== i))}>Quitar</button></div>
            <div className="cura-item-campos"><label>Cuánto le echaste <span className="prow"><input aria-label={`Dosis de ${p?.n ?? it.car?.n}`} inputMode="decimal" value={it.dosis} onChange={(e) => set('dosis', e.target.value)} /><span className="muted">{p?.u}</span></span></label>
              <label>Para qué plaga <input aria-label={`Plaga de ${p?.n ?? it.car?.n}`} value={it.plaga} onChange={(e) => set('plaga', e.target.value)} placeholder="Opcional" maxLength={80} /></label></div>
            <span className="muted small">Carencia: {(it.car ?? p) && diasCarencia((it.car ?? p)!, cu.some((c) => dest(c) === 'exportacion') ? 'exportacion' : 'mercado_interno')} días</span></div></div> })}
        <h3>{items.length ? 'Agregar otro producto' : 'Elegí lo que aplicaste'}</h3>
        <div className="prod-grid">{prods.map((p) => <button key={p.id} className="prod-tile" onClick={() => setItems([...items, { p: p.id, dosis: String(p.f.d), plaga: p.f.plaga ?? '' }])}><ProductoFoto p={p.f} px={56} /><span><strong>{p.f.n}</strong><span className="muted small">{[p.f.t, p.f.plaga].filter(Boolean).join(' · ')}</span></span></button>)}
          {!nuevo && <button className="prod-tile nuevo" onClick={() => setNuevo(true)}><span className="prod-mas" aria-hidden="true">+</span><span><strong>Otro producto</strong><span className="muted small">¿No está en la lista? Cargalo con foto.</span></span></button>}</div>
        {nuevo && <div className="detail"><h3>Producto nuevo</h3><ProductoForm boton="Guardar y agregar a la cura" onCancel={() => setNuevo(false)} onSaved={(id, p) => { setItems((xs) => [...xs, { p: id, dosis: String(p.d), plaga: p.plaga ?? '' }]); setNuevo(false) }} /></div>}
        <p className="muted small">La dosis viene cargada con la habitual del producto. Cambiala si usaste otra.</p></>}
      {step === 2 && <><h2>Revisá antes de guardar</h2><p>Aplicación del <strong>{fmtDate(fecha)}</strong>:</p><ul className="plain">{items.map((i, k) => <li key={k} className="prow"><ProductoFoto p={map[i.p]} px={32} /><span><strong>{map[i.p]?.n ?? i.car?.n}</strong> · {i.dosis} {map[i.p]?.u}{i.plaga.trim() && <> · para {i.plaga.trim()}</>}</span></li>)}</ul>
        <ul className="plain">{resumen.map((r) => <li key={r.id}><strong>{r.nombre}</strong> ({r.donde}): libre para cosechar el <strong>{fmtDate(r.libre)}</strong> ({r.libre > todayISO() ? `faltan ${Math.round((Date.parse(r.libre) - Date.parse(todayISO())) / 864e5)} días` : 'ya libre'})</li>)}</ul>
        <Field label="Nota (opcional)"><input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} /></Field></>}
      {err && <p className="err" role="alert">{err}</p>}{ok && <p className="ok" role="status">{ok} <button className="link" onClick={() => go('inicio')}>Ver Inicio</button></p>}
      <div className="quick">{step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Anterior</button>}{step < 2 ? <button className="btn primary" onClick={siguiente}>Siguiente</button> : <button className="btn primary" onClick={() => void guardar()}>{editId ? 'Guardar corrección' : 'Guardar cura'}</button>}</div></section>}
    <section className="card"><h2>Últimas curas</h2>{hist.length ? <ul className="plain">{hist.map((c) => <li key={c.id} className={`between ${c.id === editId ? 'editando' : ''}`}><span><strong>{fmtDate(c.f.fecha)}</strong> · {dondeCura(c.f)} · {c.f.items.map((i) => `${i.car?.n ?? map[i.p]?.n ?? '—'}${i.plaga ? ` (${i.plaga})` : ''}`).join(', ')}</span><span className="acciones"><button className="link" aria-label={`Editar la cura del ${fmtDate(c.f.fecha)}`} onClick={() => editar(c)}>Editar</button><button className="link bad" onClick={async () => { if (await ask({ title: '¿Anular esta cura?', body: 'Cambian los días de carencia de las fincas y cuadros donde se aplicó.', ok: 'Anular', danger: true })) { if (c.id === editId) limpiar(); void store.remove('curacion', c.id) } }}>Anular</button></span></li>)}</ul> : <Empty>Todavía no registraste curas.</Empty>}</section>
    <Productos /></div>
}

function ProductosVacio() {
  const { store } = useData(), [busy, setBusy] = useState(false)
  return <section className="card"><h2>Primero cargá tus productos</h2><p className="muted">Para calcular la carencia necesitamos los productos que usás, con los días de espera que dice la <strong>etiqueta</strong>.</p>
    <div className="quick"><button className={`btn primary ${busy ? 'busy' : ''}`} disabled={busy} onClick={async () => { setBusy(true); for (const p of PRODUCTOS_EJEMPLO) await store.patch('producto', uuidv7(), { ...p }) }}>Cargar productos de ejemplo</button></div>
    <p className="note warn">Los días de ejemplo son orientativos. Verificá siempre la carencia en la etiqueta y en la normativa vigente (SENASA y país de destino) antes de cosechar.</p><Productos /></section>
}

function Productos() {
  const { store } = useData(), { rows } = useProductos()
  return <details className="card"><summary><strong>Mis productos ({rows.length})</strong></summary>
    <ul className="plain">{rows.map((p) => <li key={p.id} className="between"><span className="prow"><ProductoFoto p={p.f} px={40} /><span>{p.f.n} <span className="muted small">{p.f.plaga ? `· para ${p.f.plaga} ` : ''}· carencia {p.f.c} d (interno) / {p.f.e} d (exportación) · {p.f.d} {p.f.u}</span></span></span><button className="link bad" onClick={() => void store.remove('producto', p.id)}>Quitar</button></li>)}</ul>
    <h3>Agregar producto</h3><ProductoForm /></details>
}
export { addDays }
