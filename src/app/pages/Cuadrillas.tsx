import { useEffect, useMemo, useRef, useState } from 'react'
import { useData } from '../DataProvider'
import { useAuth } from '../AuthProvider'
import { useCosechas, useCuadrillas, useCuadros, useFincas, useServicios, useServiciosOk, useVerPlata } from '../hooks'
import { resumenCuadrillas } from '../../domain/operaciones'
import { fmtDate, temporada, todayISO } from '../../domain/dates'
import { fmtMonto, fmtPlata } from '../../domain/costos'
import {
  ESTADOS, LABORES, UNIDADES, UNIDAD_HABITUAL, aprobar, cuentas, estadoDe, montoDe, nombreLabor, okId, rechazar, servicioDeForm, tarifaSugerida, unidad,
  type Estado, type FormServicio,
} from '../../domain/servicios'
import { nombreMiembro } from '../../domain/tareas'
import type { Firma, LaborServicio, Moneda, Servicio, UnidadServicio } from '../../domain/types'
import type { Row } from '../../domain/carencia'
import { can } from '../../plans/plans'
import { uuidv7 } from '../../lib/ids'
import { useConfirm } from '../../ui/Dialog'
import { CuadroPicker, Empty, Field, Pill, PrecioEnLinea, nombresCuadros } from '../ui'

const ars = (n: number) => n.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
const cantTxt = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 })
const FORM_VACIO = (cu: string): FormServicio => ({ fecha: todayISO(), cu, cuadros: [], prov: '', provN: '', labor: '', laborN: '', u: 'ha', cant: '', tarifa: '', moneda: 'ARS', nota: '' })
const TONO: Record<Estado, 'ok' | 'warn' | 'bad' | 'neutral'> = { pendiente: 'warn', cambiada: 'warn', aprobada: 'neutral', rechazada: 'bad', pagada: 'ok' }
type Filtro = 'todas' | 'aprobar' | 'pagar' | 'pagadas'

/**
 * Cuadrillas y contratistas: quién trabaja en la finca, las labores que hizo cada uno (poda, pulverización, raleo, cosecha…)
 * por ha, hora, jornal o bin, y su aprobación y pago. El Encargado carga; el Dueño aprueba, rechaza y marca pagado.
 */
export function Cuadrillas() {
  const { store } = useData(), ask = useConfirm(), { user, org } = useAuth()
  const verPlata = useVerPlata(), dueño = !!org && can.aprobarServicios(org.role)
  const yo: Firma = { u: user?.id ?? 'local', n: nombreMiembro(user?.name, user?.email), f: todayISO() }
  const cuad = useCuadrillas(), cos = useCosechas(), fincas = useFincas(), cuadros = useCuadros(), servicios = useServicios(), oks = useServiciosOk()
  const temps = useMemo(() => [...new Set([temporada(todayISO()), ...servicios.map((s) => temporada(s.f.fecha)), ...cos.map((c) => temporada(c.f.fecha))])].sort().reverse(), [servicios, cos])
  const [temp, setTemp] = useState(temporada(todayISO()))
  const res = useMemo(() => resumenCuadrillas(cos, cuad, temp), [cos, cuad, temp])
  const ctas = useMemo(() => cuentas(servicios, oks, cuad, temp), [servicios, oks, cuad, temp])
  const nombreProv = (s: Servicio) => (s.prov ? cuad.find((c) => c.id === s.prov)?.f.n ?? 'Contratista quitado' : s.provN ?? 'Sin nombre')
  const nombreFinca = (id: string) => fincas.find((x) => x.id === id)?.f.n ?? '—', cols = (id: string) => fincas.find((x) => x.id === id)?.f.cols ?? 1

  // ---------- labores: alta y corrección ----------
  const [f, setF] = useState<FormServicio>(FORM_VACIO('')), [editId, setEditId] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null), [okMsg, setOkMsg] = useState<string | null>(null), saving = useRef(false), formRef = useRef<HTMLElement>(null)
  const [tarifaTocada, setTarifaTocada] = useState(false), [otro, setOtro] = useState(false)
  useEffect(() => { if (!f.cu && fincas[0]) setF((x) => ({ ...x, cu: fincas[0].id })) }, [fincas])   // la lista llega después del primer render
  const finca = fincas.find((x) => x.id === f.cu), deFinca = cuadros.filter((c) => c.f.finca_id === f.cu)
  const haSel = (f.cuadros.length ? deFinca.filter((c) => f.cuadros.includes(c.id)) : deFinca).reduce((s, c) => s + (Number(c.f.ha) || 0), 0)
  // Tarifa de la última vez para ese contratista, labor y unidad (si no la tocaste a mano).
  useEffect(() => {
    if (editId || tarifaTocada || !verPlata) return
    const t = tarifaSugerida(servicios, cuad, f.prov, f.labor, f.u)
    setF((x) => ({ ...x, tarifa: t ? String(t.tarifa).replace('.', ',') : '', moneda: t?.moneda ?? x.moneda }))
  }, [f.prov, f.labor, f.u])

  async function guardar() {
    if (saving.current) return
    const r = servicioDeForm(f, todayISO(), editId ? undefined : { u: yo.u, n: yo.n }); if ('error' in r) return setErr(r.error)
    setErr(null); saving.current = true
    try {
      const campos: Record<string, unknown> = { ...r.ok }
      if (editId) {
        // Al corregir se manda todo: `cuadros: []` vuelve a toda la finca, `nota: ''` borra la nota, sin contratista de la lista se borra `prov`.
        campos.nota = r.ok.nota ?? ''; campos.provN = r.ok.provN ?? ''; campos.laborN = r.ok.laborN ?? ''
        // Quien no ve la plata no recibe la tarifa del servidor: si deja el campo vacío, no se la borramos.
        if (!verPlata && !f.tarifa.trim()) { delete campos.tarifa; delete campos.moneda }
      }
      await store.patch('servicio', editId ?? uuidv7(), campos)
      const e = editId ? estadoDe(r.ok, oks.get(editId)) : 'pendiente'
      setOkMsg(`Labor ${editId ? 'corregida' : 'guardada'}: ${nombreLabor(r.ok)} de ${f.prov ? cuad.find((c) => c.id === f.prov)?.f.n : r.ok.provN}, ${cantTxt(r.ok.cant)} ${unidad(r.ok.u, r.ok.cant)}.${e === 'cambiada' ? ' Como ya estaba aprobada, vuelve a quedar por aprobar.' : dueño ? '' : ' Queda por aprobar del Dueño.'}`)
      if (temporada(r.ok.fecha) !== temp) setTemp(temporada(r.ok.fecha))
      setEditId(null); setTarifaTocada(false); setF({ ...FORM_VACIO(f.cu), prov: f.prov, provN: f.provN, labor: f.labor, laborN: f.laborN, u: f.u, moneda: f.moneda, tarifa: f.tarifa })
    } finally { saving.current = false }
  }
  function editar(s: Row<Servicio>) {
    setEditId(s.id); setErr(null); setOkMsg(null); setTarifaTocada(true); setOtro(!s.f.prov)
    setF({ fecha: s.f.fecha, cu: s.f.cu, cuadros: s.f.cuadros ?? [], prov: s.f.prov ?? '', provN: s.f.provN ?? '', labor: s.f.labor, laborN: s.f.laborN ?? '', u: s.f.u, cant: cantTxt(s.f.cant).replace(/\./g, ''),
      tarifa: s.f.tarifa ? String(s.f.tarifa).replace('.', ',') : '', moneda: s.f.moneda ?? 'ARS', nota: s.f.nota ?? '' })
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  function cancelar() { setEditId(null); setErr(null); setTarifaTocada(false); setOtro(false); setF(FORM_VACIO(f.cu)) }

  // ---------- aprobación (solo el Dueño) ----------
  const [rechazando, setRechazando] = useState<string | null>(null), [motivo, setMotivo] = useState('')
  const okPatch = (id: string, campos: object) => store.patch('servicio_ok', okId(id), campos as Record<string, unknown>)
  async function aprobarUna(s: Row<Servicio>) { const o = aprobar(s.id, s.f, yo); if (o) await okPatch(s.id, o) }
  async function rechazarUna(s: Row<Servicio>) { await okPatch(s.id, rechazar(s.id, s.f, yo, motivo)); setRechazando(null); setMotivo('') }
  async function pagar(s: Row<Servicio>) { await okPatch(s.id, { estado: 'pagado', pag: yo }) }
  async function deshacer(s: Row<Servicio>, e: Estado) {
    const t = e === 'pagada' ? '¿Deshacer el pago?' : e === 'rechazada' ? '¿Deshacer el rechazo?' : '¿Deshacer la aprobación?'
    if (!await ask({ title: t, body: e === 'pagada' ? 'Vuelve a quedar aprobada y a pagar.' : 'Vuelve a quedar por aprobar y deja de contar en Costos.', ok: 'Deshacer' })) return
    await okPatch(s.id, e === 'pagada' ? { estado: 'aprobado', pag: null } : { estado: null })
  }

  const [filtro, setFiltro] = useState<Filtro>(dueño ? 'aprobar' : 'todas')
  const deTemp = servicios.filter((s) => s.f.fecha && temporada(s.f.fecha) === temp).sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : a.f.fecha > b.f.fecha ? -1 : 0))
  const conEstado = deTemp.map((s) => ({ s, e: estadoDe(s.f, oks.get(s.id)) }))
  const nAprobar = conEstado.filter((x) => x.e === 'pendiente' || x.e === 'cambiada').length
  const lista = conEstado.filter(({ e }) => filtro === 'todas' || (filtro === 'aprobar' ? e === 'pendiente' || e === 'cambiada' : filtro === 'pagar' ? e === 'aprobada' : e === 'pagada'))
  const sum = (k: 'montoPorAprobar' | 'aPagar' | 'pagado') => { const a: Partial<Record<Moneda, number>> = {}; for (const c of ctas) for (const [m, v] of Object.entries(c[k]) as [Moneda, number][]) a[m] = (a[m] ?? 0) + v; return a }

  // ---------- cuadrillas / contratistas ----------
  const [q, setQ] = useState({ n: '', jefe: '', personas: '8', tarifa: '' }), [qErr, setQErr] = useState<string | null>(null)
  async function addCuadrilla() {
    const personas = Number(q.personas), tarifa = verPlata && q.tarifa.trim() ? Number(q.tarifa.replace(/\./g, '').replace(',', '.')) : null
    if (q.n.trim().length < 2) return setQErr('Poné un nombre (por ej. “Cuadrilla de Juan” o “Pulverizaciones Pérez”).')
    if (!Number.isInteger(personas) || personas < 1 || personas > 200) return setQErr('La cantidad de personas debe ser un número entre 1 y 200.')
    if (tarifa != null && !(tarifa > 0)) return setQErr('El pago por bin debe ser un número mayor que 0, o dejalo vacío.')
    await store.patch('cuadrilla', uuidv7(), { n: q.n.trim(), jefe: q.jefe.trim(), personas, tarifa, activa: true }); setQ({ n: '', jefe: '', personas: '8', tarifa: '' }); setQErr(null)
  }
  const totalBins = res.reduce((s, r) => s + (r.pago ?? 0), 0)
  const activas = cuad.filter((c) => c.f.activa || c.id === f.prov)

  return <div className="page cuadrillas"><h1>Cuadrillas y contratistas</h1>
    <p className="muted">Quién trabaja en tus fincas y qué hizo: poda, pulverización, raleo, cosecha, por hectárea, hora, jornal o bin. {dueño ? 'Vos aprobás cada labor y la marcás pagada; recién aprobada suma en Costos.' : 'Cargá cada labor y el Dueño la aprueba.'}</p>
    <Field label="Temporada (julio a junio)"><select value={temp} onChange={(e) => setTemp(e.target.value)}>{temps.map((t) => <option key={t} value={t}>{t}</option>)}</select></Field>

    <div className="tiles">
      <div className={`tile ${nAprobar ? 'warn' : ''}`}><b>{nAprobar}</b><span>{nAprobar === 1 ? 'labor por aprobar' : 'labores por aprobar'}</span><small>{verPlata && nAprobar ? fmtMonto(sum('montoPorAprobar'), 'Sin tarifa') : 'De terceros, en la temporada'}</small></div>
      {verPlata && <div className="tile"><b>{fmtMonto(sum('aPagar'), '$ 0')}</b><span>aprobado, a pagar</span><small>Pagado: {fmtMonto(sum('pagado'), '$ 0')}</small></div>}
      <div className="tile"><b>{res.reduce((s, r) => s + r.bins, 0)}</b><span>bines cosechados</span><small>{verPlata && totalBins ? `Bines × pago por bin: ${ars(totalBins)}` : 'Por todas las cuadrillas'}</small></div>
    </div>

    <section className="card"><div className="between"><h2>Labores de {temp}</h2></div>
      <div className="chips" role="group" aria-label="Filtrar labores">{([['aprobar', `Por aprobar${nAprobar ? ` (${nAprobar})` : ''}`], ['pagar', 'A pagar'], ['pagadas', 'Pagadas'], ['todas', 'Todas']] as [Filtro, string][]).map(([k, t]) =>
        <button key={k} className={`chip ${filtro === k ? 'on' : ''}`} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t}</button>)}</div>
      {lista.length ? <ul className="plain labores">{lista.map(({ s, e }) => { const ok = oks.get(s.id), m = montoDe(s.f)
        return <li key={s.id} className={`labor ${s.id === editId ? 'editando' : ''}`}>
          <div className="between"><span><strong>{fmtDate(s.f.fecha)} · {nombreLabor(s.f)} · {nombreProv(s.f)}</strong><br />
            <small className="muted">{cantTxt(s.f.cant)} {unidad(s.f.u, s.f.cant)}{verPlata && s.f.tarifa ? ` × ${fmtPlata(s.f.tarifa, s.f.moneda)} = ${fmtPlata(m!, s.f.moneda)}` : verPlata ? ' · sin tarifa' : ''} · {nombreFinca(s.f.cu)}{s.f.cuadros?.length ? ` (${nombresCuadros(s.f.cuadros, cuadros, cols(s.f.cu))})` : ' (toda la finca)'}
              {s.f.carg ? ` · cargó ${s.f.carg.n}` : ''}{s.f.nota ? ` · ${s.f.nota}` : ''}</small></span>
            <Pill k={TONO[e]}>{ESTADOS[e]}</Pill></div>
          {ok?.apr && e !== 'pendiente' && <small className="muted">{ok.estado === 'rechazado' ? 'Rechazó' : 'Aprobó'} {ok.apr.n} el {fmtDate(ok.apr.f)}{verPlata && ok.estado !== 'rechazado' ? ` por ${fmtPlata(ok.monto, ok.moneda)}` : ''}{ok.pag && e === 'pagada' ? ` · pagó ${ok.pag.n} el ${fmtDate(ok.pag.f)}` : ''}{ok.motivo ? ` · Motivo: ${ok.motivo}` : ''}</small>}
          {e === 'cambiada' && <small className="tagw">Se corrigió después de {ok?.estado === 'rechazado' ? 'rechazarla' : 'aprobarla'}{verPlata && ok?.estado === 'aprobado' ? ` (se había aprobado ${cantTxt(ok.cant)} ${unidad(s.f.u, ok.cant)} × ${fmtPlata(ok.tarifa, ok.moneda)})` : ''}.</small>}
          {rechazando === s.id ? <div className="inline"><input autoFocus value={motivo} maxLength={140} onChange={(ev) => setMotivo(ev.target.value)} placeholder="Motivo (opcional): no se hizo, mal contada…" aria-label="Motivo del rechazo" />
            <button className="btn small" onClick={() => void rechazarUna(s)}>Rechazar</button><button className="btn small ghost" onClick={() => { setRechazando(null); setMotivo('') }}>Cancelar</button></div>
          : <span className="acciones">
            {dueño && (e === 'pendiente' || e === 'cambiada') && (m != null ? <button className="btn small primary" onClick={() => void aprobarUna(s)}>Aprobar {fmtPlata(m, s.f.moneda)}</button> : <small className="tagw">Falta la tarifa: tocá Editar</small>)}
            {dueño && (e === 'pendiente' || e === 'cambiada') && <button className="link bad" onClick={() => { setRechazando(s.id); setMotivo('') }}>Rechazar</button>}
            {dueño && e === 'aprobada' && <button className="btn small" onClick={() => void pagar(s)}>Marcar pagada</button>}
            {dueño && (e === 'aprobada' || e === 'rechazada' || e === 'pagada') && <button className="link" onClick={() => void deshacer(s, e)}>Deshacer</button>}
            {(dueño || e === 'pendiente' || e === 'cambiada' || e === 'rechazada') && <button className="link" aria-label={`Editar la labor ${nombreLabor(s.f)} del ${fmtDate(s.f.fecha)}`} onClick={() => editar(s)}>Editar</button>}
            {(dueño || e === 'pendiente' || e === 'rechazada') && <button className="link bad" onClick={async () => { if (await ask({ title: '¿Anular esta labor?', body: 'Deja de contar en Costos y en la cuenta del contratista. Esta acción queda registrada.', ok: 'Anular', danger: true })) { if (s.id === editId) cancelar(); void store.remove('servicio', s.id) } }}>Anular</button>}
          </span>}
        </li> })}</ul>
        : <Empty>{filtro === 'aprobar' ? 'No hay labores por aprobar.' : filtro === 'pagar' ? 'No hay labores aprobadas sin pagar.' : filtro === 'pagadas' ? 'Todavía no marcaste labores pagadas.' : 'Todavía no cargaste labores de terceros en esta temporada.'}</Empty>}
    </section>

    {verPlata && ctas.length > 0 && <section className="card"><h2>Cuenta con cada uno</h2><ul className="plain">{ctas.map((c) => <li key={c.prov} className="between">
      <span><strong>{c.nombre}</strong><br /><small className="muted">{c.labores} {c.labores === 1 ? 'labor' : 'labores'}{c.porAprobar ? ` · ${c.porAprobar} por aprobar (${fmtMonto(c.montoPorAprobar, 'sin tarifa')})` : ''}</small></span>
      <span className="num">A pagar <strong>{fmtMonto(c.aPagar, '$ 0')}</strong><br /><small className="muted">Pagado {fmtMonto(c.pagado, '$ 0')}</small></span></li>)}</ul></section>}

    <section className="card" ref={formRef}><h2>{editId ? 'Corregir labor' : 'Cargar una labor de terceros'}</h2>
      {editId && <div className="banner info edicion" role="status"><span>Estás corrigiendo una labor.{oks.get(editId)?.estado && oks.get(editId)?.estado !== 'pagado' ? ' Si cambiás cantidad o tarifa, vuelve a quedar por aprobar.' : ''}</span><button className="btn small ghost" onClick={cancelar}>Cancelar corrección</button></div>}
      {!fincas.length ? <Empty>Primero cargá una finca en “Fincas”.</Empty> : <>
        <div className="chips">{fincas.map((x) => <button key={x.id} className={`chip ${f.cu === x.id ? 'on' : ''}`} aria-pressed={f.cu === x.id} onClick={() => setF({ ...f, cu: x.id, cuadros: x.id === f.cu ? f.cuadros : [] })}>{x.f.n}</button>)}</div>
        <div className="two"><Field label="¿Quién la hizo?"><select value={otro ? 'otro' : f.prov} onChange={(e) => { const v = e.target.value; setOtro(v === 'otro'); setF({ ...f, prov: v === 'otro' ? '' : v, provN: v === 'otro' ? f.provN : '' }) }}>
            <option value="">Elegí…</option>{activas.map((c) => <option key={c.id} value={c.id}>{c.f.n}</option>)}<option value="otro">Otro (escribir el nombre)</option></select></Field>
          <Field label="Fecha"><input type="date" max={todayISO()} value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Field></div>
        {otro && <Field label="Nombre del contratista"><input value={f.provN} maxLength={60} onChange={(e) => setF({ ...f, provN: e.target.value })} placeholder="Pulverizaciones Pérez" /></Field>}
        <Field label="¿Qué labor?"><div className="chips">{(Object.entries(LABORES) as [LaborServicio, string][]).map(([k, v]) => <button key={k} className={`chip ${f.labor === k ? 'on' : ''}`} aria-pressed={f.labor === k}
          onClick={() => setF({ ...f, labor: k, u: f.labor ? f.u : UNIDAD_HABITUAL[k] })}>{v}</button>)}</div></Field>
        {f.labor === 'otra' && <Field label="¿Cuál?"><input value={f.laborN} maxLength={40} onChange={(e) => setF({ ...f, laborN: e.target.value })} placeholder="Atado, colocación de malla…" /></Field>}
        {f.labor === 'cosecha' && <p className="muted small">Las cosechas que cargás en “Cosecha” con su cuadrilla ya suman solas en Costos (bines × pago por bin). Cargá acá solo la cosecha que se paga por ha u hora, o la de alguien que no anotás en Cosecha, para no contarla dos veces.</p>}
        <Field label="Se paga por"><div className="chips">{(Object.keys(UNIDADES) as UnidadServicio[]).map((u) => <button key={u} className={`chip ${f.u === u ? 'on' : ''}`} aria-pressed={f.u === u} onClick={() => setF({ ...f, u })}>{UNIDADES[u][0]}</button>)}</div></Field>
        {deFinca.length > 0 && <><h3>¿En toda la finca o en algunos cuadros?</h3>
          <CuadroPicker key={f.cu} titulo={`Cuadros de ${finca?.f.n ?? ''}`} cuadros={deFinca} cols={finca?.f.cols ?? 1} sel={f.cuadros} onChange={(cuadros) => setF({ ...f, cuadros })} /></>}
        <div className="two"><Field label={`Cantidad (${UNIDADES[f.u][1]})`}><input inputMode="decimal" value={f.cant} onChange={(e) => setF({ ...f, cant: e.target.value })} placeholder={f.u === 'ha' && haSel ? cantTxt(haSel) : 'Ej.: 12'} />
            {f.u === 'ha' && haSel > 0 && f.cant !== cantTxt(haSel) && <button type="button" className="link small" onClick={() => setF({ ...f, cant: cantTxt(haSel) })}>Usar {cantTxt(haSel)} ha {f.cuadros.length ? 'de los cuadros elegidos' : 'de la finca'}</button>}</Field>
          <Field label={`Tarifa por ${UNIDADES[f.u][0]} (opcional)`}><div className="inline"><select aria-label="Moneda" value={f.moneda} onChange={(e) => setF({ ...f, moneda: e.target.value as Moneda })}><option value="ARS">$</option><option value="USD">US$</option></select>
            <input inputMode="decimal" value={f.tarifa} onChange={(e) => { setTarifaTocada(true); setF({ ...f, tarifa: e.target.value }) }} placeholder={!verPlata && editId ? 'sin cambios' : 'Lo acordado'} /></div>
            {!verPlata && <small className="muted">El Dueño la revisa al aprobar.</small>}</Field></div>
        <div className="two"><Field label="Nota (opcional)"><input value={f.nota} maxLength={200} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="N.º de factura o remito, máquina…" /></Field>
          {verPlata && (() => { const m = montoDe({ cant: Number(f.cant.replace(/\./g, '').replace(',', '.')) || 0, tarifa: Number(f.tarifa.replace(/\./g, '').replace(',', '.')) || null }); return m ? <p className="note"><strong>Total: {fmtPlata(m, f.moneda)}</strong></p> : null })()}</div>
        {err && <p className="err" role="alert">{err}</p>}{okMsg && <p className="note ok" role="status">{okMsg}</p>}
        <button className="btn primary" onClick={() => void guardar()}>{editId ? 'Guardar corrección' : 'Guardar labor'}</button></>}
    </section>

    <section className="card"><h2>Cuadrillas y contratistas</h2><p className="muted small">Al cargar una cosecha elegís la cuadrilla y los bines se suman solos.</p>
      <div className="list">{!res.length && <Empty>Todavía no cargaste cuadrillas ni contratistas.</Empty>}
        {res.map((r) => <div key={r.id} className={`row ${r.f.activa ? '' : 'done'}`}><span className="grow"><strong>{r.f.n}</strong><br /><small className="muted">{r.f.jefe ? `Jefe: ${r.f.jefe} · ` : ''}{r.f.personas} personas</small></span>
          <span className="num"><strong>{r.bins}</strong> bines · {r.dias} días{verPlata && r.pago != null && <><br /><small className="muted">{ars(r.pago)}</small></>}</span>
          {verPlata && <PrecioEnLinea label={`Pago por bin de ${r.f.n}`} monedas={false} valor={r.f.tarifa} unidad="bin" onSave={(tarifa) => void store.patch('cuadrilla', r.id, { tarifa })} />}
          <button className="link" onClick={() => void store.patch('cuadrilla', r.id, { activa: !r.f.activa })}>{r.f.activa ? 'Pausar' : 'Activar'}</button>
          <button className="link bad" onClick={async () => { if (await ask({ title: `¿Quitar “${r.f.n}”?`, body: 'Las cosechas y labores que ya cargó quedan en el historial.', ok: 'Quitar', danger: true })) void store.remove('cuadrilla', r.id) }}>Quitar</button></div>)}</div>
      <h3>Nueva cuadrilla o contratista</h3>
      <div className="two"><Field label="Nombre"><input value={q.n} maxLength={60} onChange={(e) => setQ({ ...q, n: e.target.value })} placeholder="Cuadrilla de Juan, Pulverizaciones Pérez" /></Field><Field label="Jefe o contacto (opcional)"><input value={q.jefe} maxLength={60} onChange={(e) => setQ({ ...q, jefe: e.target.value })} /></Field></div>
      <div className="two"><Field label="Personas"><input inputMode="numeric" value={q.personas} onChange={(e) => setQ({ ...q, personas: e.target.value })} /></Field>{verPlata && <Field label="Pago por bin en cosecha, en $ (opcional)"><input inputMode="decimal" value={q.tarifa} onChange={(e) => setQ({ ...q, tarifa: e.target.value })} placeholder="Ej.: 1500" /></Field>}</div>
      <p className="muted small">Por privacidad no guardamos datos personales de cada trabajador: solo el nombre de la cuadrilla o empresa y su contacto.</p>
      {qErr && <p className="err" role="alert">{qErr}</p>}<button className="btn" onClick={() => void addCuadrilla()}>+ Agregar cuadrilla o contratista</button></section>
  </div>
}
