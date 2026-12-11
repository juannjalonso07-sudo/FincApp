import { useRef, useState } from 'react'
import { useData } from '../DataProvider'
import { useConfirm } from '../../ui/Dialog'
import { useCuadros, useCuras, useFincas, useProductos, useStock, type Nav } from '../hooks'
import { LoteItem, AvisoSaldo } from '../stock-ui'
import { clave, conLotes, consumoCura, loteSugerido, saldoTras } from '../../domain/stock'
import { cuadrosDeCura, cuadrosEnCarencia, curasConSimulada, diasCarencia, itemsDeCura, libreDe, type ItemEnEdicion, type Row } from '../../domain/carencia'
import { addDays, fmtDate, todayISO, isISO } from '../../domain/dates'
import { PRODUCTOS_EJEMPLO } from '../../domain/ejemplos'
import type { Curacion as Cura } from '../../domain/types'
import { uuidv7 } from '../../lib/ids'
import { CuadroPicker, Empty, Field, Steps, nombresCuadros } from '../ui'
import { ProductoFoto, ProductoForm } from '../productos'
import { ubicacionFinca } from '../../domain/finca'
import { climaParaCura, lugarClima } from '../climaCura'
import { HistorialRegistro } from '../historial'
import { Recetas } from '../recetas'
import { responsableDeReceta } from '../../domain/recetas'
import type { Receta } from '../../domain/types'
import { CIELOS, DIRECCIONES, FORM_VACIO, MAQUINAS, camposAplicacion, camposAplicacionCorreccion, formDeCura, climaTexto, faltanDatos, sugerenciaDeUltima, validarAplicacion, type FormAplicacion } from '../../domain/aplicacion'

export function Curacion({ go, preset }: Nav) {
  const ask = useConfirm()
  const { store } = useData(), fincas = useFincas(), cuadros = useCuadros(), curas = useCuras(), { rows: prods, map } = useProductos(), { st } = useStock()
  const [cq, setCq] = useState<Record<string, string[]>>({})   // por finca, los cuadros elegidos; sin entrada = toda la finca
  const [step, setStep] = useState(0), [cu, setCu] = useState<string[]>(preset?.fincaId ? [preset.fincaId] : []), [fecha, setFecha] = useState(todayISO())
  const saving = useRef(false), formRef = useRef<HTMLElement>(null)
  const [recId, setRecId] = useState<string | null>(null)   // la receta que se está aplicando
  const [editId, setEditId] = useState<string | null>(null)   // la cura que se está corrigiendo; null = cura nueva
  const [ap, setAp] = useState<FormAplicacion>(FORM_VACIO), [apListo, setApListo] = useState(false)   // datos del cuaderno de campo; al llegar al paso se proponen los de la última cura
  const CLIMA: (keyof FormAplicacion)[] = ['viento', 'dir', 'temp', 'hum', 'cielo']
  const setA = (k: keyof FormAplicacion, v: string) => { setAp((a) => ({ ...a, [k]: v })); if (CLIMA.includes(k)) setMet((m) => (m?.estado === 'ok' ? { ...m, tocado: true } : m)) }
  /** El clima que se trajo solo de MET Norway: para qué hora, o por qué no se pudo. `tocado`: el usuario lo cambió a mano (ya no se pisa). */
  const [met, setMet] = useState<{ estado: 'buscando' | 'ok' | 'sin-dato' | 'sin-lugar' | 'otro-dia'; hora?: string; tocado?: boolean } | null>(null)
  const [abierto, setAbierto] = useState(true)   // en "¿Cómo?": false = se muestra el resumen y se pasa de un toque
  const [verHist, setVerHist] = useState<string | null>(null)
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

  /** El lote sale solo del galpón: el que vence primero entre los que tienen saldo. Si no se lleva stock de ese producto, queda sin lote. */
  const conLote = (it: ItemEnEdicion): ItemEnEdicion => { const l = loteSugerido(st.get(clave('producto', it.p)), fecha); return l ? { ...it, lote: l } : it }
  /** Ítems a guardar, con el lote de los nuevos (los que ya estaban en una cura guardada conservan el suyo, o ninguno). */
  const itemsFinales = () => conLotes(itemsDeCura(items, map), 'producto', st, fecha, (_, i) => !items[i].car)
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
      if (!apListo) { const s = sugerenciaDeUltima(curas); setAp(s); setApListo(true); setAbierto(!completo(s)); void traerClima(s, false) }
    }
    if (step === 2) { const e = validarAplicacion(ap); if (e) return setErr(e) }
    setStep(step + 1)
  }
  async function guardar() {
    if (saving.current) return; saving.current = true
    try {
    const its = itemsFinales()
    const parcial = Object.keys(cuadrosAGuardar).length > 0
    // Al corregir se mandan todos los campos: `cuadros: {}` vuelve a "toda la finca" y los datos de la aplicación que se borraron se vacían (un patch no puede sacar un campo).
    await store.patch('curacion', editId ?? uuidv7(), { fecha, cu, items: its, nota: nota.trim(), ...(parcial || editId ? { cuadros: cuadrosAGuardar } : {}), ...(editId ? camposAplicacionCorreccion(ap) : camposAplicacion(ap)), ...(recId && !editId ? { rec: recId } : {}) })
    const nq = Object.values(cuadrosAGuardar).reduce((s, l) => s + l.length, 0), verbo = editId ? 'corregida' : 'guardada'
    setOk(parcial && cu.length === 1 ? `Cura ${verbo} en ${nq} ${nq === 1 ? 'cuadro' : 'cuadros'} de ${resumen[0].nombre}.` : `Cura ${verbo} en ${cu.length} ${cu.length === 1 ? 'finca' : 'fincas'}${parcial ? ' (en algunas, solo los cuadros elegidos)' : ''}.`)
    limpiar()
    } finally { saving.current = false }
  }
  function limpiar() { setMet(null); setAbierto(true); setStep(0); setCu([]); setCq({}); setItems([]); setNota(''); setNuevo(false); setAp(FORM_VACIO); setApListo(false); setFecha(todayISO()); setEditId(null); setRecId(null); setErr(null) }
  /** Arranca una cura nueva con lo que indicó la receta: finca, cuadros, productos y dosis, y el responsable técnico que la firmó. */
  function aplicarReceta(r: { id: string; f: Receta }) {
    limpiar(); setRecId(r.id); setCu([r.f.cu]); if (r.f.cuadros?.length) setCq({ [r.f.cu]: r.f.cuadros })
    setItems(r.f.items.filter((i) => map[i.p]).map((i) => conLote({ p: i.p, dosis: String(i.dosis), plaga: i.plaga ?? '' })))
    setAp({ ...sugerenciaDeUltima(curas), resp: responsableDeReceta(r.f), receta: r.f.nro ?? '' }); setApListo(true); setOk(null); setStep(1)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  /** Carga una cura ya guardada en el asistente para corregirla. */
  function editar(c: Row<Cura>) {
    setEditId(c.id); setCu([...c.f.cu]); setCq(Object.fromEntries(Object.entries(c.f.cuadros ?? {}).filter(([id, l]) => c.f.cu.includes(id) && l.length)))
    setFecha(c.f.fecha); setNota(c.f.nota ?? ''); setAp(formDeCura(c.f)); setApListo(true); setAbierto(!completo(formDeCura(c.f))); setMet(null); setVerHist(null); setNuevo(false); setErr(null); setOk(null); setStep(0)
    setItems(c.f.items.map((i) => ({ p: i.p, dosis: String(i.dosis), plaga: i.plaga ?? '', ...(i.car ? { car: i.car } : {}), ...(i.lote ? { lote: i.lote } : {}) })))
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  /**
   * Completa el clima con el de MET Norway para la hora de la aplicación (o ahora, si no cargó la hora).
   * Solo llena lo que está vacío, salvo `pisar` (botón "Traer clima" o cambio de hora con el clima que ya vino de MET).
   * MET es pronóstico: sirve para curas de hoy, cargadas al rato. Para otra fecha se carga a mano.
   */
  async function traerClima(base: FormAplicacion, pisar: boolean, hora = base.hora) {
    if (fecha !== todayISO()) return setMet({ estado: 'otro-dia' })
    const l = lugarClima(cu.map((id) => fincas.find((f) => f.id === id)).map((f) => (f ? ubicacionFinca(f.f) : null)).find(Boolean) ?? null)
    if (!l) return setMet({ estado: 'sin-lugar' })
    const ms = hora ? new Date(`${fecha}T${hora}:00`).getTime() : Date.now()
    setMet({ estado: 'buscando' })
    const p = await climaParaCura(l, ms)
    if (!p) return setMet({ estado: 'sin-dato' })
    const d = new Date(p.t), hh = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    const s = (n?: number) => (n === undefined ? '' : String(n).replace('.', ','))
    const nuevo: Partial<FormAplicacion> = { viento: s(p.viento), dir: p.dir ?? '', temp: s(p.temp), hum: s(p.hum), cielo: p.cielo ?? '' }
    setAp((a) => { const sinClima = CLIMA.every((k) => !a[k]); if (!pisar && !sinClima) return a; return { ...a, ...nuevo } })
    setMet({ estado: 'ok', hora: hh })
  }
  function cambiarHora(v: string) {
    setA('hora', v)
    if (/^\d{2}:\d{2}$/.test(v) && met?.estado !== 'buscando' && !met?.tocado && fecha === todayISO()) void traerClima(ap, met?.estado === 'ok', v)
  }
  const dondeCura = (c: Cura) => c.cu.map((id) => { const n = fincas.find((f) => f.id === id)?.f.n ?? '—', sel = cuadrosDeCura(c, id); return sel ? `${n} (${nombresCuadros(sel, cuadros, cols(id))})` : n }).join(', ')
  const nombres = { producto: (id: string) => map[id]?.n, finca: (id: string) => fincas.find((f) => f.id === id)?.f.n, cuadros: (ids: string[], f?: string) => nombresCuadros(ids, cuadros, f ? cols(f) : 1) }
  /** Cómo queda el galpón con esta cura (al corregir, la versión vieja ya estaba descontada). */
  function saldoCura() {
    const nueva: Cura = { fecha, cu, items: itemsDeCura(items, map), nota: '', ...(Object.keys(cuadrosAGuardar).length ? { cuadros: cuadrosAGuardar } : {}), ...camposAplicacion(ap) }
    const vieja = editId ? curas.find((c) => c.id === editId)?.f : undefined
    return saldoTras(st, 'producto', nueva.items, consumoCura(nueva, map, fincas, cuadros), vieja?.items, vieja && consumoCura(vieja, map, fincas, cuadros))
  }
  const hist = [...curas].sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : -1)).slice(0, 15)

  const editando = editId ? curas.find((c) => c.id === editId) : undefined
  return <div className="page"><h1>Registrar cura</h1><p className="muted">Anotá qué aplicaste y dónde. La app calcula sola cuándo podés volver a cosechar.</p>
    <Recetas onAplicar={aplicarReceta} />
    {!prods.length && !editId ? <ProductosVacio /> : <section className="card" ref={formRef}>{recId && !editId && <div className="banner info edicion" role="status"><span>Estás aplicando una <strong>receta</strong>: ya vienen la finca, los productos, las dosis y el responsable técnico. Revisá y completá cómo se aplicó.</span><button className="btn small ghost" onClick={limpiar}>Cancelar</button></div>}{editId && <div className="banner info edicion" role="status"><span>Estás corrigiendo la cura del <strong>{fmtDate(editando?.f.fecha ?? fecha)}</strong>. Al guardar se recalcula la carencia.</span><button className="btn small ghost" onClick={limpiar}>Cancelar corrección</button></div>}<Steps labels={['¿Dónde?', '¿Qué aplicaste?', '¿Cómo?', 'Confirmar']} step={step} />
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
            <span className="muted small">Carencia: {(it.car ?? p) && diasCarencia((it.car ?? p)!, cu.some((c) => dest(c) === 'exportacion') ? 'exportacion' : 'mercado_interno')} días</span>
            <LoteItem s={st.get(clave('producto', it.p))} lote={it.lote} fecha={fecha} onChange={(lote) => setItems(items.map((x, j) => (j === i ? { ...x, lote } : x)))} /></div></div> })}
        <h3>{items.length ? 'Agregar otro producto' : 'Elegí lo que aplicaste'}</h3>
        <div className="prod-grid">{prods.map((p) => <button key={p.id} className="prod-tile" onClick={() => setItems([...items, conLote({ p: p.id, dosis: String(p.f.d), plaga: p.f.plaga ?? '' })])}><ProductoFoto p={p.f} px={56} /><span><strong>{p.f.n}</strong><span className="muted small">{[p.f.t, p.f.plaga].filter(Boolean).join(' · ')}</span></span></button>)}
          {!nuevo && <button className="prod-tile nuevo" onClick={() => setNuevo(true)}><span className="prod-mas" aria-hidden="true">+</span><span><strong>Otro producto</strong><span className="muted small">¿No está en la lista? Cargalo con foto.</span></span></button>}</div>
        {nuevo && <div className="detail"><h3>Producto nuevo</h3><ProductoForm boton="Guardar y agregar a la cura" onCancel={() => setNuevo(false)} onSaved={(id, p) => { setItems((xs) => [...xs, { p: id, dosis: String(p.d), plaga: p.plaga ?? '' }]); setNuevo(false) }} /></div>}
        <p className="muted small">La dosis viene cargada con la habitual del producto. Cambiala si usaste otra.</p></>}
      {step === 2 && <><p className="muted small">Lo piden el cuaderno de campo de SENASA (Buenas Prácticas Agrícolas) y GlobalG.A.P. Te proponemos lo de la última cura y el clima de MET Norway: cambialo si hizo falta.</p>
        <Field label="Hora de inicio"><input type="time" value={ap.hora} onChange={(e) => cambiarHora(e.target.value)} /></Field>
        {!abierto ? <div className="como-resumen"><ResumenAplicacion ap={ap} /><NotaMet met={met} onTraer={() => void traerClima(ap, true)} /><div><button className="btn small ghost" onClick={() => setAbierto(true)}>Cambiar estos datos</button></div></div> : <>
        <div className="two"><Field label="Quién aplicó (nombre y apellido)"><input value={ap.apl} onChange={(e) => setA('apl', e.target.value)} maxLength={80} autoComplete="name" /></Field>
          <Field label="Máquina o equipo"><input value={ap.maq} onChange={(e) => setA('maq', e.target.value)} maxLength={80} list="maquinas-cura" placeholder="Ej.: turbina Hatsuta 2000 L" /></Field></div>
        <div className="two"><Field label="Caldo por hectárea (litros)"><input inputMode="decimal" value={ap.caldo} onChange={(e) => setA('caldo', e.target.value)} placeholder="Ej.: 1500" /></Field></div>
        <datalist id="maquinas-cura">{MAQUINAS.map((m) => <option key={m} value={m} />)}</datalist>
        <h3>Clima al aplicar</h3>
        <NotaMet met={met} onTraer={() => void traerClima(ap, true)} />
        <div className="two"><Field label="Viento (km/h)"><input inputMode="decimal" value={ap.viento} onChange={(e) => setA('viento', e.target.value)} /></Field>
          <Field label="Viene del"><select value={ap.dir} onChange={(e) => setA('dir', e.target.value)}><option value="">—</option>{DIRECCIONES.map((d) => <option key={d}>{d}</option>)}</select></Field>
          <Field label="Temperatura (°C)"><input inputMode="decimal" value={ap.temp} onChange={(e) => setA('temp', e.target.value)} /></Field>
          <Field label="Humedad (%)"><input inputMode="decimal" value={ap.hum} onChange={(e) => setA('hum', e.target.value)} /></Field>
          <Field label="Cielo"><select value={ap.cielo} onChange={(e) => setA('cielo', e.target.value)}><option value="">—</option>{CIELOS.map((c) => <option key={c}>{c}</option>)}</select></Field></div>
        <h3>Responsable técnico</h3>
        <div className="two"><Field label="Quién indicó la cura (nombre y matrícula)"><input value={ap.resp} onChange={(e) => setA('resp', e.target.value)} maxLength={100} placeholder="Ej.: Ing. Agr. Ana Pérez, MP 1234" /></Field>
          <Field label="N° de receta agronómica (si tu provincia la pide)"><input value={ap.receta} onChange={(e) => setA('receta', e.target.value)} maxLength={40} /></Field></div></>}</>}
      {step === 3 && <><h2>Revisá antes de guardar</h2><p>Aplicación del <strong>{fmtDate(fecha)}</strong>:</p><ul className="plain">{items.map((i, k) => <li key={k} className="prow"><ProductoFoto p={map[i.p]} px={32} /><span><strong>{map[i.p]?.n ?? i.car?.n}</strong> · {i.dosis} {map[i.p]?.u}{i.plaga.trim() && <> · para {i.plaga.trim()}</>}{i.lote && <span className="muted"> · lote {i.lote.l}</span>}</span></li>)}</ul>
        <ul className="plain">{resumen.map((r) => <li key={r.id}><strong>{r.nombre}</strong> ({r.donde}): libre para cosechar el <strong>{fmtDate(r.libre)}</strong> ({r.libre > todayISO() ? `faltan ${Math.round((Date.parse(r.libre) - Date.parse(todayISO())) / 864e5)} días` : 'ya libre'})</li>)}</ul>
        <ResumenAplicacion ap={ap} />
        <AvisoSaldo saldos={saldoCura()} nombre={(p) => map[p]?.n ?? 'el producto'} />
        <Field label="Nota (opcional)"><input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} /></Field></>}
      {err && <p className="err" role="alert">{err}</p>}{ok && <p className="ok" role="status">{ok} <button className="link" onClick={() => go('inicio')}>Ver Inicio</button></p>}
      <div className="quick">{step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Anterior</button>}{step < 3 ? <button className="btn primary" onClick={siguiente}>Siguiente</button> : <button className="btn primary" onClick={() => void guardar()}>{editId ? 'Guardar corrección' : 'Guardar cura'}</button>}</div></section>}
    <section className="card"><h2>Últimas curas</h2>{hist.length ? <ul className="plain">{hist.map((c) => <li key={c.id} className={`between con-hist ${c.id === editId ? 'editando' : ''}`}><span><strong>{fmtDate(c.f.fecha)}</strong> · {dondeCura(c.f)} · {c.f.items.map((i) => `${i.car?.n ?? map[i.p]?.n ?? '—'}${i.plaga ? ` (${i.plaga})` : ''}`).join(', ')}{c.f.apl && <span className="muted"> · aplicó {c.f.apl}</span>}</span><span className="acciones"><button className="link" aria-label={`Editar la cura del ${fmtDate(c.f.fecha)}`} onClick={() => editar(c)}>Editar</button><button className="link" aria-expanded={verHist === c.id} onClick={() => setVerHist(verHist === c.id ? null : c.id)}>Cambios</button><button className="link bad" onClick={async () => { if (await ask({ title: '¿Anular esta cura?', body: 'Cambian los días de carencia de las fincas y cuadros donde se aplicó.', ok: 'Anular', danger: true })) { if (c.id === editId) limpiar(); void store.remove('curacion', c.id) } }}>Anular</button></span>{verHist === c.id && <HistorialRegistro id={c.id} nombres={nombres} />}</li>)}</ul> : <Empty>Todavía no registraste curas.</Empty>}</section>
    <Productos /></div>
}

/** Están los datos que se repiten de una cura a otra: se puede pasar el paso "¿Cómo?" de un toque. */
const completo = (a: FormAplicacion) => !!(a.apl.trim() && a.maq.trim() && a.caldo.trim())

/** De dónde salió el clima (MET Norway pide citarlo) o por qué no se trajo solo. */
function NotaMet({ met, onTraer }: { met: { estado: string; hora?: string; tocado?: boolean } | null; onTraer(): void }) {
  if (!met) return null
  const traer = <button className="link" onClick={onTraer}>Traer clima de MET</button>
  if (met.estado === 'buscando') return <p className="muted small" role="status">Buscando el clima…</p>
  if (met.estado === 'ok') return <p className="muted small fuente-met">{met.tocado ? 'Cambiaste el clima a mano.' : `Clima de las ${met.hora}, del pronóstico de MET Norway (Datos de MET Norway). Si no coincide con lo que viste, cambialo.`}{met.tocado && traer}</p>
  if (met.estado === 'sin-dato') return <p className="note warn fuente-met">No hay dato de clima para esa hora (sin señal, o fue hace más de un rato). Cargalo a mano. {traer}</p>
  if (met.estado === 'sin-lugar') return <p className="muted small">Para que el clima se cargue solo, marcá la finca en el Mapa o elegí el lugar en Clima.</p>
  return <p className="muted small">El clima se trae solo para las curas de hoy. Para otra fecha, cargalo a mano.</p>
}

/** En la confirmación: cómo se aplicó, y qué le falta para el cuaderno de campo (se avisa, no se exige). */
function ResumenAplicacion({ ap }: { ap: FormAplicacion }) {
  const c = camposAplicacion(ap), falta = faltanDatos(c), clima = climaTexto(c.clima)
  const lineas = [c.apl && `Aplicó ${c.apl}${c.hora ? ` desde las ${c.hora}` : ''}`, c.maq && `con ${c.maq}`, c.caldo !== undefined && `${String(c.caldo).replace('.', ',')} L de caldo por ha`, clima, c.resp && `Indicó ${c.resp}${c.receta ? ` (receta ${c.receta})` : ''}`].filter(Boolean)
  return <>{lineas.length > 0 && <p>{lineas.join(' · ')}</p>}
    {falta.length > 0 && <p className="note warn">Para el cuaderno de campo falta {falta.length === 1 ? falta[0] : `${falta.slice(0, -1).join(', ')} y ${falta[falta.length - 1]}`}. Podés guardar igual.</p>}</>
}

function ProductosVacio() {
  const { store } = useData(), [busy, setBusy] = useState(false)
  return <section className="card"><h2>Primero cargá tus productos</h2><p className="muted">Para calcular la carencia necesitamos los productos que usás, con los días de espera que dice la <strong>etiqueta</strong>.</p>
    <div className="quick"><button className={`btn primary ${busy ? 'busy' : ''}`} disabled={busy} onClick={async () => { setBusy(true); for (const p of PRODUCTOS_EJEMPLO) await store.patch('producto', uuidv7(), { ...p }) }}>Cargar productos de ejemplo</button></div>
    <p className="note warn">Los días de ejemplo son orientativos. Verificá siempre la carencia en la etiqueta y en la normativa vigente (SENASA y país de destino) antes de cosechar.</p><Productos /></section>
}

function Productos() {
  const { store } = useData(), { rows } = useProductos(), [edit, setEdit] = useState<string | null>(null)
  return <details className="card"><summary><strong>Mis productos ({rows.length})</strong></summary>
    <ul className="plain">{rows.map((p) => <li key={p.id}>{edit === p.id
      ? <div className="detail"><h3>Corregir {p.f.n}</h3><ProductoForm key={p.id} editar={{ id: p.id, p: p.f }} boton="Guardar cambios" onCancel={() => setEdit(null)} onSaved={() => setEdit(null)} /><p className="muted small">Las curas ya guardadas no cambian: conservan la carencia que tenía el producto cuando se aplicó.</p></div>
      : <div className="between"><span className="prow"><ProductoFoto p={p.f} px={40} /><span>{p.f.n} <span className="muted small">{p.f.plaga ? `· para ${p.f.plaga} ` : ''}· carencia {p.f.c} d (interno) / {p.f.e} d (exportación) · {p.f.d} {p.f.u}{p.f.senasa ? ` · SENASA ${p.f.senasa}` : ''}</span></span></span>
        <span className="acciones"><button className="link" aria-label={`Editar ${p.f.n}`} onClick={() => setEdit(p.id)}>Editar</button><button className="link bad" onClick={() => void store.remove('producto', p.id)}>Quitar</button></span></div>}</li>)}</ul>
    <h3>Agregar producto</h3><ProductoForm /></details>
}
export { addDays }
