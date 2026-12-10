import { useRef, useState } from 'react'
import { useData } from '../DataProvider'
import { useConfirm } from '../../ui/Dialog'
import { useCuadros, useFertilizaciones, useFertilizantes, useFincas, useStock, type Nav } from '../hooks'
import { AvisoSaldo, LoteItem } from '../stock-ui'
import { clave, conLotes, consumoFert, loteSugerido, saldoTras } from '../../domain/stock'
import type { Row } from '../../domain/carencia'
import { fmtDate, todayISO, isISO } from '../../domain/dates'
import { numero } from '../../domain/aplicacion'
import { EQUIPOS, FERTILIZANTES_EJEMPLO, FERTILIZANTE_VACIO, FORM_FERT_VACIO, METODOS, PRESENTACIONES, camposFert, cuadrosDeFert, fertilizanteDeForm, formDeFert, grado, itemsDeFert, sugerenciaFert, unidadesFert, unidadesItem, unidadesTexto, validarFormFert, type FormFert, type FormFertilizante } from '../../domain/fertilizacion'
import type { Fertilizacion as Fert, Fertilizante, ItemFert, MetodoFert } from '../../domain/types'
import { uuidv7 } from '../../lib/ids'
import { CuadroPicker, Empty, Field, Steps, nombresCuadros } from '../ui'
import { ElegirFoto, ProductoFoto } from '../productos'

interface ItemEnEdicion { p: string; dosis: string; g?: ItemFert['g']; lote?: ItemFert['lote'] }

/** Fertilización: qué fertilizante, cuánto por ha, cómo (fertirriego, al suelo, foliar), dónde y quién. Calcula las unidades de N, P₂O₅ y K₂O. */
export function Fertilizacion({ go, preset }: Nav) {
  const ask = useConfirm()
  const { store } = useData(), fincas = useFincas(), cuadros = useCuadros(), ferts = useFertilizaciones(), { rows: prods, map } = useFertilizantes(), { st } = useStock()
  const [cq, setCq] = useState<Record<string, string[]>>({})
  const [step, setStep] = useState(0), [cu, setCu] = useState<string[]>(preset?.fincaId ? [preset.fincaId] : []), [fecha, setFecha] = useState(todayISO())
  const saving = useRef(false), formRef = useRef<HTMLElement>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [ap, setAp] = useState<FormFert>(FORM_FERT_VACIO), [apListo, setApListo] = useState(false)
  const setA = (k: keyof FormFert, v: string) => setAp((a) => ({ ...a, [k]: v }))
  const [items, setItems] = useState<ItemEnEdicion[]>([]), [nuevo, setNuevo] = useState(false), [nota, setNota] = useState(''), [err, setErr] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null)
  const cols = (id: string) => fincas.find((f) => f.id === id)?.f.cols ?? 1
  const nombre = (id: string) => fincas.find((f) => f.id === id)?.f.n ?? '—'
  const cuadrosAGuardar = Object.fromEntries(cu.filter((id) => cq[id]?.length).map((id) => [id, cq[id]]))
  const toggleFinca = (id: string) => {
    if (cu.includes(id)) { setCu(cu.filter((x) => x !== id)); const { [id]: _, ...rest } = cq; setCq(rest) } else setCu([...cu, id])
  }
  const itemsGuardables = () => itemsDeFert(items, map)
  /** El lote sale solo del galpón (el que vence primero con saldo). Los ítems de una fertilización ya guardada conservan el suyo, o ninguno. */
  const conLote = (it: ItemEnEdicion): ItemEnEdicion => { const l = loteSugerido(st.get(clave('fertilizante', it.p)), fecha); return l ? { ...it, lote: l } : it }
  const itemsFinales = () => conLotes(itemsGuardables(), 'fertilizante', st, fecha, (_, i) => !items[i].g)
  function saldoFert() {
    const nueva: Fert = { fecha, cu, items: itemsGuardables(), met: (ap.met || 'suelo') as MetodoFert, nota: '', ...(Object.keys(cuadrosAGuardar).length ? { cuadros: cuadrosAGuardar } : {}) }
    const vieja = editId ? ferts.find((x) => x.id === editId)?.f : undefined
    return saldoTras(st, 'fertilizante', nueva.items, consumoFert(nueva, fincas, cuadros), vieja?.items, vieja && consumoFert(vieja, fincas, cuadros))
  }

  function siguiente() {
    setErr(null)
    if (step === 0 && !cu.length) return setErr('Elegí al menos una finca.')
    if (step === 1) {
      if (!isISO(fecha)) return setErr('Elegí la fecha de la fertilización.')
      if (fecha > todayISO()) return setErr('La fecha no puede ser futura. Para algo a futuro usá “Tareas”.')
      if (!items.length) return setErr('Agregá al menos un fertilizante.')
      if (items.some((i) => !((numero(i.dosis) ?? 0) > 0))) return setErr('Revisá las dosis: deben ser números mayores que 0.')
      if (!apListo) { setAp(sugerenciaFert(ferts)); setApListo(true) }
    }
    if (step === 2) { const e = validarFormFert(ap); if (e) return setErr(e) }
    setStep(step + 1)
  }
  async function guardar() {
    if (saving.current) return; saving.current = true
    try {
      const parcial = Object.keys(cuadrosAGuardar).length > 0
      await store.patch('fertilizacion', editId ?? uuidv7(), { fecha, cu, items: itemsFinales(), nota: nota.trim(), ...(parcial || editId ? { cuadros: cuadrosAGuardar } : {}), ...camposFert(ap, !!editId) })
      const verbo = editId ? 'corregida' : 'guardada', nq = Object.values(cuadrosAGuardar).reduce((s, l) => s + l.length, 0)
      setOk(parcial && cu.length === 1 ? `Fertilización ${verbo} en ${nq} ${nq === 1 ? 'cuadro' : 'cuadros'} de ${nombre(cu[0])}.` : `Fertilización ${verbo} en ${cu.length} ${cu.length === 1 ? 'finca' : 'fincas'}${parcial ? ' (en algunas, solo los cuadros elegidos)' : ''}.`)
      limpiar()
    } finally { saving.current = false }
  }
  function limpiar() { setStep(0); setCu([]); setCq({}); setItems([]); setNota(''); setNuevo(false); setAp(FORM_FERT_VACIO); setApListo(false); setFecha(todayISO()); setEditId(null); setErr(null) }
  function editar(x: Row<Fert>) {
    setEditId(x.id); setCu([...x.f.cu]); setCq(Object.fromEntries(Object.entries(x.f.cuadros ?? {}).filter(([id, l]) => x.f.cu.includes(id) && l.length)))
    setFecha(x.f.fecha); setNota(x.f.nota ?? ''); setAp(formDeFert(x.f)); setApListo(true); setNuevo(false); setErr(null); setOk(null); setStep(0)
    setItems(x.f.items.map((i) => ({ p: i.p, dosis: String(i.dosis).replace('.', ','), ...(i.g ? { g: i.g } : {}), ...(i.lote ? { lote: i.lote } : {}) })))
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const donde = (x: Fert) => x.cu.map((id) => { const sel = cuadrosDeFert(x, id); return sel ? `${nombre(id)} (${nombresCuadros(sel, cuadros, cols(id))})` : nombre(id) }).join(', ')
  const hist = [...ferts].sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : -1)).slice(0, 15)
  const editando = editId ? ferts.find((x) => x.id === editId) : undefined
  const nombreItem = (i: { p: string; g?: ItemFert['g'] }) => map[i.p]?.n ?? i.g?.n ?? 'Fertilizante quitado'
  const unidad = (i: { p: string; g?: ItemFert['g'] }) => map[i.p]?.u ?? i.g?.u ?? 'kg/ha'
  const tot = unidadesFert({ items: itemsGuardables() }, map)
  const comoTexto = [ap.apl.trim() && `Aplicó ${ap.apl.trim()}${ap.hora ? ` desde las ${ap.hora}` : ''}`, ap.maq.trim() && `con ${ap.maq.trim()}`, ap.resp.trim() && `Indicó ${ap.resp.trim()}`].filter(Boolean).join(' · ')

  return <div className="page"><h1>Registrar fertilización</h1><p className="muted">Anotá qué fertilizante pusiste, cuánto y cómo. La app calcula las unidades de nitrógeno, fósforo y potasio por hectárea.</p>
    {!prods.length && !editId ? <FertilizantesVacio /> : <section className="card" ref={formRef}>{editId && <div className="banner info edicion" role="status"><span>Estás corrigiendo la fertilización del <strong>{fmtDate(editando?.f.fecha ?? fecha)}</strong>.</span><button className="btn small ghost" onClick={limpiar}>Cancelar corrección</button></div>}
      <Steps labels={['¿Dónde?', '¿Qué pusiste?', '¿Cómo?', 'Confirmar']} step={step} />
      {step === 0 && <><p>¿En qué fincas fertilizaste?</p><div className="chips">{fincas.map((f) => <button key={f.id} className={`chip ${cu.includes(f.id) ? 'on' : ''}`} aria-pressed={cu.includes(f.id)} onClick={() => toggleFinca(f.id)}>{f.f.n}</button>)}</div>{!fincas.length && <Empty>Primero cargá una finca en “Fincas”.</Empty>}
        {cu.map((id) => { const qs = cuadros.filter((c) => c.f.finca_id === id); if (!qs.length) return null
          return <div key={id}><h3>{nombre(id)}: ¿toda la finca o algunos cuadros?</h3>
            <CuadroPicker titulo={`Cuadros fertilizados en ${nombre(id)}`} cuadros={qs} cols={cols(id)} sel={cq[id] ?? []} onChange={(sel) => setCq({ ...cq, [id]: sel })} /></div> })}</>}
      {step === 1 && <><Field label="Fecha"><input type="date" value={fecha} max={todayISO()} onChange={(e) => setFecha(e.target.value)} /></Field>
        {items.map((it, i) => { const p = map[it.p], u = unidadesItem({ p: it.p, dosis: numero(it.dosis) ?? 0, ...(it.g ? { g: it.g } : {}) }, p)
          return <div key={i} className="item cura-item"><ProductoFoto p={p} def="bolsa" /><div className="cura-item-cuerpo"><div className="between"><strong>{nombreItem(it)}</strong><button className="link bad" onClick={() => setItems(items.filter((_, j) => j !== i))}>Quitar</button></div>
            <div className="cura-item-campos"><label>Cuánto pusiste por ha <span className="prow"><input aria-label={`Dosis de ${nombreItem(it)}`} inputMode="decimal" value={it.dosis} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, dosis: e.target.value } : x)))} /><span className="muted">{unidad(it)}</span></span></label></div>
            <span className="muted small">{u ? `Aporta ${unidadesTexto(u)}` : 'Para calcular las unidades de este líquido falta su densidad (kg/L).'}</span>
            <LoteItem s={st.get(clave('fertilizante', it.p))} lote={it.lote} fecha={fecha} onChange={(lote) => setItems(items.map((x, j) => (j === i ? { ...x, lote } : x)))} /></div></div> })}
        <h3>{items.length ? 'Agregar otro fertilizante' : 'Elegí lo que pusiste'}</h3>
        <div className="prod-grid">{prods.map((p) => <button key={p.id} className="prod-tile" onClick={() => setItems([...items, conLote({ p: p.id, dosis: String(p.f.d).replace('.', ',') })])}><ProductoFoto p={p.f} px={56} def="bolsa" /><span><strong>{p.f.n}</strong><span className="muted small">{[grado(p.f), p.f.t].filter(Boolean).join(' · ')}</span></span></button>)}
          {!nuevo && <button className="prod-tile nuevo" onClick={() => setNuevo(true)}><span className="prod-mas" aria-hidden="true">+</span><span><strong>Otro fertilizante</strong><span className="muted small">¿No está en la lista? Cargalo con foto.</span></span></button>}</div>
        {nuevo && <div className="detail"><h3>Fertilizante nuevo</h3><FertilizanteForm boton="Guardar y agregar" onCancel={() => setNuevo(false)} onSaved={(id, p) => { setItems((xs) => [...xs, { p: id, dosis: String(p.d).replace('.', ',') }]); setNuevo(false) }} /></div>}
        <p className="muted small">La dosis viene cargada con la habitual del fertilizante. Cambiala si usaste otra.</p></>}
      {step === 2 && <><p>¿Cómo lo aplicaste?</p>
        <div className="chips" role="group" aria-label="Método">{(Object.keys(METODOS) as MetodoFert[]).map((m) => <button key={m} className={`chip ${ap.met === m ? 'on' : ''}`} aria-pressed={ap.met === m} onClick={() => setA('met', m)}>{METODOS[m]}</button>)}</div>
        <p className="muted small">Te proponemos lo de la última fertilización: cambialo si hizo falta.</p>
        <div className="two"><Field label="Quién aplicó (nombre y apellido)"><input value={ap.apl} onChange={(e) => setA('apl', e.target.value)} maxLength={80} autoComplete="name" /></Field>
          <Field label="Hora de inicio"><input type="time" value={ap.hora} onChange={(e) => setA('hora', e.target.value)} /></Field>
          <Field label="Equipo"><input value={ap.maq} onChange={(e) => setA('maq', e.target.value)} maxLength={80} list="equipos-fert" placeholder="Ej.: inyector de fertirriego" /></Field>
          <Field label="Quién la indicó (nombre y matrícula)"><input value={ap.resp} onChange={(e) => setA('resp', e.target.value)} maxLength={100} placeholder="Ej.: Ing. Agr. Ana Pérez, MP 1234" /></Field></div>
        <datalist id="equipos-fert">{EQUIPOS.map((m) => <option key={m} value={m} />)}</datalist></>}
      {step === 3 && <><h2>Revisá antes de guardar</h2><p>{ap.met ? METODOS[ap.met] : 'Fertilización'} del <strong>{fmtDate(fecha)}</strong> en {cu.map((id) => { const sel = cq[id]?.length ? cq[id] : null; return sel ? `${nombre(id)} (${nombresCuadros(sel, cuadros, cols(id))})` : nombre(id) }).join(', ')}:</p>
        <ul className="plain">{items.map((i, k) => <li key={k} className="prow"><ProductoFoto p={map[i.p]} px={32} def="bolsa" /><span><strong>{nombreItem(i)}</strong> · {i.dosis} {unidad(i)}{i.lote && <span className="muted"> · lote {i.lote.l}</span>}</span></li>)}</ul>
        <p><strong>Unidades por hectárea:</strong> {unidadesTexto(tot)}{tot.incompleto && <span className="muted"> (sin contar los líquidos sin densidad)</span>}</p>
        {comoTexto && <p>{comoTexto}</p>}
        <AvisoSaldo saldos={saldoFert()} nombre={(p) => map[p]?.n ?? 'el fertilizante'} />
        {!ap.apl.trim() && <p className="note warn">Para el cuaderno de campo conviene anotar quién aplicó. Podés guardar igual.</p>}
        <Field label="Nota (opcional)"><input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} /></Field></>}
      {err && <p className="err" role="alert">{err}</p>}{ok && <p className="ok" role="status">{ok} <button className="link" onClick={() => go('inicio')}>Ver Inicio</button></p>}
      <div className="quick">{step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Anterior</button>}{step < 3 ? <button className="btn primary" onClick={siguiente}>Siguiente</button> : <button className="btn primary" onClick={() => void guardar()}>{editId ? 'Guardar corrección' : 'Guardar fertilización'}</button>}</div></section>}
    <section className="card"><h2>Últimas fertilizaciones</h2>{hist.length ? <ul className="plain">{hist.map((x) => { const u = unidadesFert(x.f, map)
      return <li key={x.id} className={`between ${x.id === editId ? 'editando' : ''}`}><span><strong>{fmtDate(x.f.fecha)}</strong> · {METODOS[x.f.met] ?? ''} · {donde(x.f)} · {x.f.items.map((i) => `${i.g?.n ?? map[i.p]?.n ?? '—'} ${String(i.dosis).replace('.', ',')} ${i.g?.u ?? map[i.p]?.u ?? ''}`.trim()).join(', ')}<span className="muted"> · {unidadesTexto(u)}{x.f.apl ? ` · aplicó ${x.f.apl}` : ''}</span></span>
        <span className="acciones"><button className="link" aria-label={`Editar la fertilización del ${fmtDate(x.f.fecha)}`} onClick={() => editar(x)}>Editar</button><button className="link bad" onClick={async () => { if (await ask({ title: '¿Anular esta fertilización?', body: 'Deja de figurar en el cuaderno de campo.', ok: 'Anular', danger: true })) { if (x.id === editId) limpiar(); void store.remove('fertilizacion', x.id) } }}>Anular</button></span></li> })}</ul> : <Empty>Todavía no registraste fertilizaciones.</Empty>}</section>
    <MisFertilizantes /></div>
}

function FertilizantesVacio() {
  const { store } = useData(), [busy, setBusy] = useState(false)
  return <section className="card"><h2>Primero cargá tus fertilizantes</h2><p className="muted">Con el grado de la etiqueta (N-P₂O₅-K₂O) calculamos cuántas unidades de cada nutriente pusiste por hectárea.</p>
    <div className="quick"><button className={`btn primary ${busy ? 'busy' : ''}`} disabled={busy} onClick={async () => { setBusy(true); for (const p of FERTILIZANTES_EJEMPLO) await store.patch('fertilizante', uuidv7(), { ...p }) }}>Cargar fertilizantes de ejemplo</button></div>
    <p className="note warn">Los grados de ejemplo son los típicos. Verificá siempre el de la etiqueta de tu fertilizante.</p><MisFertilizantes /></section>
}

function MisFertilizantes() {
  const { store } = useData(), { rows } = useFertilizantes()
  return <details className="card"><summary><strong>Mis fertilizantes ({rows.length})</strong></summary>
    <ul className="plain">{rows.map((p) => <li key={p.id} className="between"><span className="prow"><ProductoFoto p={p.f} px={40} def="bolsa" /><span>{p.f.n} <span className="muted small">· {grado(p.f)}{p.f.otros ? ` + ${p.f.otros}` : ''}{p.f.t ? ` · ${p.f.t}` : ''} · {String(p.f.d).replace('.', ',')} {p.f.u}{p.f.dens ? ` · ${String(p.f.dens).replace('.', ',')} kg/L` : ''}</span></span></span><button className="link bad" onClick={() => void store.remove('fertilizante', p.id)}>Quitar</button></li>)}</ul>
    <h3>Agregar fertilizante</h3><FertilizanteForm /></details>
}

/** Cargar un fertilizante propio con foto. Se guarda primero en el equipo (anda sin señal). */
export function FertilizanteForm({ onSaved, onCancel, boton = 'Agregar' }: { onSaved?(id: string, p: Fertilizante): void; onCancel?(): void; boton?: string }) {
  const { store } = useData(), [f, setF] = useState<FormFertilizante>(FERTILIZANTE_VACIO), [err, setErr] = useState<string | null>(null), saving = useRef(false)
  const set = (k: keyof FormFertilizante, v: string) => setF({ ...f, [k]: v })
  async function add() {
    if (saving.current) return
    const r = fertilizanteDeForm(f); if ('error' in r) return setErr(r.error)
    setErr(null); saving.current = true
    try { const id = uuidv7(); await store.patch('fertilizante', id, r.ok as unknown as Record<string, unknown>); setF(FERTILIZANTE_VACIO); onSaved?.(id, r.ok) } finally { saving.current = false }
  }
  return <div className="prod-form">
    <ElegirFoto foto={f.foto} nombre={f.n} def="bolsa" onChange={(foto) => setF({ ...f, foto })} />
    <div className="two"><Field label="Nombre del fertilizante"><input value={f.n} onChange={(e) => set('n', e.target.value)} maxLength={80} placeholder="Urea, Nitrato de calcio…" /></Field>
      <Field label="Presentación"><input value={f.t} onChange={(e) => set('t', e.target.value)} maxLength={60} list="presentaciones-fert" /></Field>
      <Field label="N (%)"><input inputMode="decimal" value={f.N} onChange={(e) => set('N', e.target.value)} placeholder="0" /></Field>
      <Field label="P₂O₅ (%)"><input inputMode="decimal" value={f.P} onChange={(e) => set('P', e.target.value)} placeholder="0" /></Field>
      <Field label="K₂O (%)"><input inputMode="decimal" value={f.K} onChange={(e) => set('K', e.target.value)} placeholder="0" /></Field>
      <Field label="Otros nutrientes (opcional)"><input value={f.otros} onChange={(e) => set('otros', e.target.value)} maxLength={80} placeholder="Ca 19 %, S 18 %…" /></Field>
      <Field label="Dosis habitual por ha"><input inputMode="decimal" value={f.d} onChange={(e) => set('d', e.target.value)} /></Field>
      <Field label="Unidad"><select value={f.u} onChange={(e) => set('u', e.target.value)}><option>kg/ha</option><option>L/ha</option></select></Field>
      {f.u === 'L/ha' && <Field label="Densidad (kg por litro)"><input inputMode="decimal" value={f.dens} onChange={(e) => set('dens', e.target.value)} placeholder="Ej.: 1,32" /></Field>}</div>
    <datalist id="presentaciones-fert">{PRESENTACIONES.map((m) => <option key={m} value={m} />)}</datalist>
    <p className="muted small">El grado (N-P₂O₅-K₂O) está en la etiqueta, por ejemplo 15-15-15.{f.u === 'L/ha' ? ' La densidad sirve para pasar los litros a kilos.' : ''}</p>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="quick"><button className="btn small primary" onClick={() => void add()}>{boton}</button>{onCancel && <button className="btn small ghost" onClick={onCancel}>Cancelar</button>}</div>
  </div>
}
