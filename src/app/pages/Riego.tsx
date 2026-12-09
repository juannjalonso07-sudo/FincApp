import { useEffect, useRef, useState } from 'react'
import { useData } from '../DataProvider'
import { useFincas, useCuadros, useRiegos, useRows, type Nav } from '../hooks'
import { METODOS, calcularRiego, cuadrosRegados, riegoManual, sistemaDe, type MetodoRiego, type RiegoCfg } from '../../domain/riego'
import { numero } from '../../domain/aplicacion'
import { etiquetaCuadro } from '../../domain/cuadros'
import { fmtDate, isISO, todayISO } from '../../domain/dates'
import type { Riego as RiegoT } from '../../domain/types'
import type { Row } from '../../domain/carencia'
import { derivedId, uuidv7 } from '../../lib/ids'
import { Turnos } from './Turnos'
import { RiegoConfig } from './RiegoConfig'
import { useConfirm } from '../../ui/Dialog'
import { CuadroPicker, Empty, Field, nombresCuadros } from '../ui'

const n1 = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 })

export function Riego({ preset }: Nav) {
  const [tab, setTab] = useState<'registrar' | 'turnos'>(() => (location.hash.includes('tab=turnos') ? 'turnos' : 'registrar')), ask = useConfirm()
  const { store } = useData(), fincas = useFincas(), cuadros = useCuadros(), riegos = useRiegos(), cfgs = useRows<RiegoCfg>('riegocfg')
  const [cu, setCu] = useState(preset?.fincaId ?? fincas[0]?.id ?? ''), [qs, setQs] = useState<string[]>([]), [fecha, setFecha] = useState(todayISO()), [horas, setHoras] = useState('4')
  const [manual, setManual] = useState(false), [valor, setValor] = useState(''), [unidad, setUnidad] = useState<'m3' | 'mm'>('m3')
  const [err, setErr] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null), formRef = useRef<HTMLElement>(null)   // el riego que se está corrigiendo
  useEffect(() => { if (!cu && fincas[0]) setCu(fincas[0].id) }, [fincas])
  const finca = fincas.find((f) => f.id === cu), cols = finca?.f.cols ?? 1
  const cfg = cfgs.find((c) => c.id === (cu ? derivedId(cu, 'riegocfg') : ''))?.f
  const deFinca = cuadros.filter((c) => c.f.finca_id === cu), regados = cuadrosRegados({ cu, cuadros: qs }, cuadros)
  const ha = regados.reduce((s, c) => s + (Number(c.f.ha) || 0), 0)
  const sinConfig = deFinca.length > 0 && deFinca.every((c) => !sistemaDe(cfg, c.id))
  const h = numero(horas) ?? NaN, v = numero(valor) ?? NaN
  const calc = !manual && h > 0 ? calcularRiego(cfg, regados, h) : null
  const pv = manual ? (v > 0 ? { ...riegoManual(v, unidad, ha), met: 'manual' } : null) : calc?.ok ? calc.r : null
  const nom = (id: string) => { const c = deFinca.find((x) => x.id === id); return c ? etiquetaCuadro(c.f, cols) : 'un cuadro' }

  async function guardar() {
    if (!cu) return setErr('Elegí la finca.'); if (!isISO(fecha) || fecha > todayISO()) return setErr('La fecha no puede ser futura.')
    if (!(h > 0 && h <= 72)) return setErr('Las horas de riego deben ser un número entre 0 y 72.')
    if (!regados.length) return setErr('Esta finca no tiene cuadros cargados. Cargalos en “Fincas”.')
    let campos: Partial<RiegoT>
    if (manual) {
      if (!(v > 0)) return setErr(`Cargá cuánta agua fue, en ${unidad === 'm3' ? 'm³' : 'mm'}.`)
      if (unidad === 'mm' && v > 500) return setErr('Más de 500 mm en un riego no parece correcto. Revisá el número.')
      campos = { ...riegoManual(v, unidad, ha), det: {}, met: 'manual' }
    } else {
      if (!calc?.ok) return setErr('Para calcular el agua falta completar cómo se riega (abajo), o cargala a mano.')
      const { m3, mm, m3ha, det, met } = calc.r; campos = { m3, mm, m3ha, det, met }
    }
    await store.patch('riego', editId ?? uuidv7(), { cu, fecha, horas: h, cuadros: qs, ...campos }); setErr(null)
    setOk(`Riego ${editId ? 'corregido' : 'guardado'}: ${n1(campos.m3!)} m³ (${n1(campos.mm!)} mm, ${n1(campos.m3ha!)} m³/ha).`)
    if (editId) cancelar(false)
  }
  function cancelar(limpiarAviso = true) { setEditId(null); setFecha(todayISO()); setQs([]); setManual(false); setValor(''); setErr(null); if (limpiarAviso) setOk(null) }
  /** Carga un riego ya guardado para corregirlo. Si se calculó con las horas, al guardar se recalcula con cómo se riega ahora; si se cargó a mano, queda el valor cargado. */
  function editar(r: Row<RiegoT>) {
    setEditId(r.id); setCu(r.f.cu); setQs(r.f.cuadros ?? []); setFecha(r.f.fecha); setHoras(String(r.f.horas).replace('.', ',')); setErr(null); setOk(null)
    const aMano = r.f.met === 'manual'; setManual(aMano); setUnidad('m3'); setValor(aMano ? String(r.f.m3).replace('.', ',') : '')
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const hist = [...riegos].sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : -1)).slice(0, 15), total = riegos.reduce((s, r) => s + r.f.m3, 0)
  const colsDe = (id: string) => fincas.find((f) => f.id === id)?.f.cols ?? 1
  const metTxt = (m?: string) => (m === 'manual' ? 'a mano' : m === 'mixto' ? 'varios sistemas' : m && m in METODOS ? METODOS[m as MetodoRiego].n.toLowerCase() : '')
  return <div className="page"><h1>Riego</h1><p className="muted">Anotá cuántas horas regaste: la app calcula los m³, los mm y los m³ por hectárea con cómo se riega cada finca. También organizás los turnos de la semana.</p>
    <div className="tabs" role="tablist"><button role="tab" aria-selected={tab === 'registrar'} onClick={() => setTab('registrar')}>Registrar</button><button role="tab" aria-selected={tab === 'turnos'} onClick={() => setTab('turnos')}>Turnos</button></div>
    {tab === 'turnos' ? <Turnos /> : <>
    <section className="card" ref={formRef}>{editId && <div className="banner info edicion" role="status"><span>Estás corrigiendo el riego del <strong>{fmtDate(riegos.find((x) => x.id === editId)?.f.fecha ?? fecha)}</strong>. {manual ? 'Quedan los m³ que cargaste a mano.' : 'El agua se recalcula al guardar.'}</span><button className="btn small ghost" onClick={() => cancelar()}>Cancelar corrección</button></div>}{!fincas.length ? <Empty>Primero cargá una finca en “Fincas”.</Empty> : <>
      <div className="chips">{fincas.map((f) => <button key={f.id} className={`chip ${cu === f.id ? 'on' : ''}`} aria-pressed={cu === f.id} onClick={() => { setCu(f.id); setQs([]) }}>{f.f.n}</button>)}</div>
      {!deFinca.length ? <Empty>Esta finca no tiene cuadros todavía. Cargalos en “Fincas” para calcular el riego.</Empty> : <>
      {deFinca.length > 1 && <><h3>¿Toda la finca o algunos cuadros?</h3><CuadroPicker key={cu + (editId ?? '')} titulo={`Cuadros regados en ${finca?.f.n ?? ''}`} cuadros={deFinca} cols={cols} sel={qs} onChange={setQs} /></>}
      <div className="two"><Field label="Fecha"><input type="date" max={todayISO()} value={fecha} onChange={(e) => setFecha(e.target.value)} /></Field><Field label="Horas de riego"><input inputMode="decimal" value={horas} onChange={(e) => setHoras(e.target.value)} /></Field></div>
      <label className="check"><input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} /><span>El agua la medí (caudalímetro o volumen del turno): la cargo a mano</span></label>
      {manual && <div className="two"><Field label={`Agua aplicada (${unidad === 'm3' ? 'm³ en total' : 'mm'})`}><input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder={unidad === 'm3' ? 'Ej.: 300' : 'Ej.: 15'} /></Field>
        <Field label="Unidad"><div className="chips">{(['m3', 'mm'] as const).map((u) => <button type="button" key={u} className={`chip ${unidad === u ? 'on' : ''}`} aria-pressed={unidad === u} onClick={() => setUnidad(u)}>{u === 'm3' ? 'm³' : 'mm'}</button>)}</div></Field></div>}
      <p className="muted small">Superficie regada: {ha.toLocaleString('es-AR')} ha.{' '}
        {pv ? <>Con {manual ? 'eso' : 'estas horas'} aplicás <strong>{n1(pv.m3)} m³</strong> ({n1(pv.mm)} mm, {n1(pv.m3ha)} m³/ha).</> : ''}</p>
      {calc && !calc.ok && !sinConfig && <div className="note warn small" role="status">Para calcular falta: {calc.faltan.slice(0, 3).map((x) => `${nom(x.cuadro)}: ${x.falta.join(', ')}`).join('; ')}{calc.faltan.length > 3 ? ` y ${calc.faltan.length - 3} cuadros más` : ''}. Completalo en “Cómo se riega” o en el cuadro (Fincas), o cargá el agua a mano.</div>}
      {sinConfig && !manual && <div className="note warn small" role="status">Primero contá cómo se riega {finca?.f.n} (abajo, se hace una sola vez). Mientras, podés cargar el agua a mano.</div>}
      {err && <p className="err" role="alert">{err}</p>}{ok && <p className="ok" role="status">{ok}</p>}<button className="btn primary" onClick={() => void guardar()}>{editId ? 'Guardar corrección' : 'Guardar riego'}</button></>}</>}</section>
    {finca && deFinca.length > 0 && <RiegoConfig fincaId={cu} fincaNombre={finca.f.n} cfg={cfg} cuadros={deFinca} cols={cols} abierta={sinConfig} />}
    <section className="card"><h2>Últimos riegos</h2><p className="muted small">Total acumulado: {Math.round(total).toLocaleString('es-AR')} m³</p>{hist.length ? <ul className="plain">{hist.map((r) => <li key={r.id} className={`between ${r.id === editId ? 'editando' : ''}`}><span><strong>{fmtDate(r.f.fecha)}</strong> · {fincas.find((f) => f.id === r.f.cu)?.f.n ?? '—'}{r.f.cuadros?.length ? ` (${nombresCuadros(r.f.cuadros, cuadros, colsDe(r.f.cu))})` : ''} · {String(r.f.horas).replace('.', ',')} h · {n1(r.f.m3)} m³ · {n1(r.f.mm)} mm{r.f.m3ha != null ? ` · ${n1(r.f.m3ha)} m³/ha` : ''}{r.f.met ? <span className="muted"> · {metTxt(r.f.met)}</span> : null}</span><span className="acciones"><button className="link" aria-label={`Editar el riego del ${fmtDate(r.f.fecha)}`} onClick={() => editar(r)}>Editar</button><button className="link bad" onClick={async () => { if (await ask({ title: '¿Quitar este riego?', ok: 'Quitar', danger: true })) { if (r.id === editId) cancelar(); void store.remove('riego', r.id) } }}>Quitar</button></span></li>)}</ul> : <Empty>Todavía no registraste riegos.</Empty>}</section></>}</div>
}
