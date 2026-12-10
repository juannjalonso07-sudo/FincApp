import { useEffect, useMemo, useState } from 'react'
import { useCosechas, useCuadros, useCuras, useFertilizaciones, useFertilizantes, useFincas, useMonitoreos, useProductos, useRiegos, useTareas, useTrampas, type Nav } from '../hooks'
import { ESP, plantasHa } from '../../domain/catalog'
import { etiquetaCuadro, nroCuadro } from '../../domain/cuadros'
import { estadoFinca, libreDe } from '../../domain/carencia'
import { fenologiaActual } from '../../domain/monitoreo'
import { fmtDate, temporada, todayISO } from '../../domain/dates'
import { PAGINA_EVENTO, TIPOS_EVENTO, haNeta, historialCuadro, resumenCuadro, temporadasDelCuadro, type DatosHistorial, type TipoEvento } from '../../domain/historial'
import { Empty, Fruit, Pill } from '../ui'
import { Icon } from '../../ui/icons'

const ICONO: Record<TipoEvento, string> = { cura: 'curacion', fert: 'fertilizacion', riego: 'riego', monitoreo: 'monitoreo', cosecha: 'cosecha', tarea: 'tareas' }
const n1 = (x: number) => x.toLocaleString('es-AR', { maximumFractionDigits: 2 })

/** Historial de un cuadro: curas, fertilización, riego, monitoreo, cosecha y tareas en una sola pantalla, con la superficie bruta y la neta. */
export function HistorialCuadro({ go, preset }: Nav) {
  const fincas = useFincas(), cuadros = useCuadros(), curas = useCuras(), { map: productos } = useProductos(), ferts = useFertilizaciones(), { map: fertilizantes } = useFertilizantes()
  const riegos = useRiegos(), mons = useMonitoreos(), { rows: trampas } = useTrampas(), cosechas = useCosechas(), tareas = useTareas(), hoy = todayISO()
  const [fincaId, setFincaId] = useState(preset?.fincaId ?? ''), [cuadroId, setCuadroId] = useState(preset?.cuadroId ?? '')
  const [temp, setTemp] = useState<string>(temporada(hoy)), [tipos, setTipos] = useState<TipoEvento[]>([])
  // Las listas llegan después del primer render: elegir la primera finca y el primer cuadro cuando aparezcan.
  useEffect(() => { if (!fincaId && fincas[0]) setFincaId(fincas[0].id) }, [fincas, fincaId])
  const finca = fincas.find((f) => f.id === fincaId) ?? null, cols = finca?.f.cols ?? 1
  const deFinca = useMemo(() => cuadros.filter((c) => c.f.finca_id === fincaId).sort((a, b) => nroCuadro(a.f, cols) - nroCuadro(b.f, cols)), [cuadros, fincaId, cols])
  useEffect(() => { if (deFinca.length && !deFinca.some((c) => c.id === cuadroId)) setCuadroId(deFinca[0].id) }, [deFinca, cuadroId])
  const q = deFinca.find((c) => c.id === cuadroId) ?? null

  const d: DatosHistorial = useMemo(() => ({ cuadros, curas, productos, ferts, fertilizantes, riegos, mons, trampas, cosechas, tareas, dest: finca?.f.dest ?? 'mercado_interno' }),
    [cuadros, curas, productos, ferts, fertilizantes, riegos, mons, trampas, cosechas, tareas, finca])
  const todos = useMemo(() => (q ? historialCuadro(q.id, d, hoy) : []), [q, d, hoy])
  const temps = useMemo(() => temporadasDelCuadro(todos, hoy), [todos, hoy])
  const res = useMemo(() => (q ? resumenCuadro(q.id, d, temp) : null), [q, d, temp])
  const lista = todos.filter((e) => (temp === 'todas' || temporada(e.fecha) === temp) && (!tipos.length || tipos.includes(e.tipo)))
  const fen = useMemo(() => (q ? fenologiaActual(cuadros, mons)[q.id] : undefined), [q, cuadros, mons])
  const carencia = useMemo(() => (q && finca ? estadoFinca(libreDe(finca.id, finca.f.dest, curas, productos, undefined, [q.id]), hoy) : null), [q, finca, curas, productos, hoy])

  const elegir = (f: string, c = '') => { setFincaId(f); setCuadroId(c); history.replaceState(null, '', `#/cuadro?f=${f}${c ? `&c=${c}` : ''}`) }
  const tocarTipo = (t: TipoEvento) => setTipos(tipos.includes(t) ? tipos.filter((x) => x !== t) : [...tipos, t])

  if (!fincas.length) return <div className="page"><h1>Historial del cuadro</h1><Empty>Todavía no cargaste ninguna finca.</Empty></div>
  const neta = q ? haNeta(q.f) : 0, bruta = q ? Number(q.f.ha) || 0 : 0, conNeta = !!q && q.f.han != null && q.f.han > 0 && neta !== bruta
  const dens = q ? q.f.dens ?? plantasHa(q.f.dh, q.f.dp) : null

  return <div className="page wide historial-cuadro"><h1>Historial del cuadro</h1>
    <p className="muted">Todo lo que se le hizo a un cuadro en una sola pantalla: curas, fertilización, riego, monitoreo, cosecha y tareas.</p>
    <div className="two">
      <label className="field"><span>Finca</span><select value={fincaId} onChange={(e) => elegir(e.target.value)}>{fincas.map((f) => <option key={f.id} value={f.id}>{f.f.n}</option>)}</select></label>
      <label className="field"><span>Cuadro</span><select value={cuadroId} onChange={(e) => elegir(fincaId, e.target.value)} disabled={!deFinca.length}>
        {deFinca.map((c) => <option key={c.id} value={c.id}>{etiquetaCuadro(c.f, cols)} · {ESP[c.f.esp]?.n ?? 'Sin cultivo'}{c.f.var ? ` ${c.f.var}` : ''}</option>)}</select></label></div>
    {!q ? <Empty>Esta finca todavía no tiene cuadros.</Empty> : <>
      <section className="card hc-cab">
        <div className="between wrap"><div className="hc-tit"><Fruit esp={q.f.esp} px={34} /><div><h2>{etiquetaCuadro(q.f, cols)} · {ESP[q.f.esp]?.n ?? 'Sin cultivo'}{q.f.var ? ` ${q.f.var}` : ''}</h2>
          <p className="muted small">{[q.f.anio ? `Plantado en ${q.f.anio}` : '', q.f.pie ? `Pie ${q.f.pie}` : '', q.f.cond ?? '', q.f.dh && q.f.dp ? `Marco ${n1(q.f.dh)} × ${n1(q.f.dp)} m` : '', dens ? `${dens.toLocaleString('es-AR')} plantas/ha` : ''].filter(Boolean).join(' · ')}</p></div></div>
          <button className="btn small" onClick={() => go('fincas', { fincaId: q.f.finca_id })}><Icon n="lapiz" size={16} />Editar el cuadro</button></div>
        <div className="hc-sup" role="group" aria-label="Superficie">
          <div><small className="muted">Superficie bruta</small><b>{n1(bruta)} ha</b><small className="muted">Todo el cuadro</small></div>
          <div><small className="muted">Superficie neta</small><b>{n1(neta)} ha</b><small className="muted">{conNeta ? `Lo plantado: ${Math.round((neta / bruta) * 100)} % de la bruta` : 'Sin cargar: se usa la bruta'}</small></div>
          {dens ? <div><small className="muted">Plantas</small><b>≈ {Math.round(dens * neta).toLocaleString('es-AR')}</b><small className="muted">Densidad × superficie neta</small></div> : null}</div>
        {!conNeta && <p className="muted small">Cargá la superficie neta (sin callejones, cabeceras ni acequias) en Fincas, al editar el cuadro: con ella se calculan las hectáreas tratadas, el total de caldo y de fertilizante, y los kilos por hectárea.</p>}
        <div className="quick">
          {carencia && (carencia.libre ? <Pill k="ok">Libre para cosechar</Pill> : <Pill k="warn">En carencia: {carencia.faltan === 1 ? 'falta 1 día' : `faltan ${carencia.faltan} días`}</Pill>)}
          {fen && <Pill k="neutral">Fenología: {fen.et} ({fmtDate(fen.fecha)})</Pill>}</div>
      </section>

      <div className="chips" role="group" aria-label="Temporada">{[...temps, 'todas'].map((t) => <button key={t} className={`chip ${temp === t ? 'on' : ''}`} aria-pressed={temp === t} onClick={() => setTemp(t)}>{t === 'todas' ? 'Todas' : `Temporada ${t}`}</button>)}</div>
      {res && temp !== 'todas' && <div className="tiles">
        <div className="tile"><span>Curas</span><b>{res.curas}</b><small>{res.monitoreos} {res.monitoreos === 1 ? 'monitoreo' : 'monitoreos'}</small></div>
        <div className="tile"><span>Fertilización</span><b>{res.fertilizaciones ? `${n1(res.npk.N)}-${n1(res.npk.P)}-${n1(res.npk.K)}` : '—'}</b><small>{res.fertilizaciones ? `N-P₂O₅-K₂O kg/ha en ${res.fertilizaciones} ${res.fertilizaciones === 1 ? 'aplicación' : 'aplicaciones'}${res.npk.incompleto ? ' (falta algún dato)' : ''}` : 'Sin fertilizaciones'}</small></div>
        <div className="tile"><span>Riego</span><b>{res.riegos ? `${res.m3.toLocaleString('es-AR')} m³` : '—'}</b><small>{res.riegos ? `${res.mm} mm en ${res.riegos} ${res.riegos === 1 ? 'riego' : 'riegos'} · ${n1(res.horas)} h` : 'Sin riegos'}</small></div>
        <div className="tile"><span>Cosecha</span><b>{res.kg ? `${res.kg.toLocaleString('es-AR')} kg` : '—'}</b><small>{res.kgHa ? `${res.kgHa.toLocaleString('es-AR')} kg por ha neta` : res.cosechas ? 'Sin superficie para calcular kg/ha' : 'Sin cosechas'}</small></div>
      </div>}

      <div className="chips" role="group" aria-label="Qué mostrar"><button className={`chip ${!tipos.length ? 'on' : ''}`} aria-pressed={!tipos.length} onClick={() => setTipos([])}>Todo</button>
        {(Object.keys(TIPOS_EVENTO) as TipoEvento[]).map((t) => <button key={t} className={`chip ${tipos.includes(t) ? 'on' : ''}`} aria-pressed={tipos.includes(t)} onClick={() => tocarTipo(t)}><Icon n={ICONO[t]} size={16} />{TIPOS_EVENTO[t]}</button>)}</div>

      <section className="card"><h2>{lista.length ? `${lista.length} ${lista.length === 1 ? 'registro' : 'registros'}` : 'Historial'}</h2>
        {!lista.length ? <Empty>{todos.length ? 'No hay registros con este filtro.' : 'Todavía no hay nada cargado para este cuadro.'}</Empty>
          : <ol className="hc-lista">{lista.map((e) => <li key={`${e.tipo}${e.id}`} className={`hc-ev hc-${e.tipo}`}>
            <span className="hc-ico" aria-hidden="true"><Icon n={ICONO[e.tipo]} size={18} /></span>
            <div className="hc-txt"><div className="hc-l1"><strong>{e.titulo}</strong><time dateTime={e.fecha} className="muted small">{fmtDate(e.fecha)}</time>
              {e.toda && <Pill k="neutral">Toda la finca</Pill>}{e.alerta && <Pill k="warn">{e.alerta}</Pill>}</div>
              {e.detalle.map((t, i) => <p key={i} className="small">{t}</p>)}</div>
            <button className="link small" onClick={() => go(PAGINA_EVENTO[e.tipo], { fincaId: q.f.finca_id })}>Ver en {TIPOS_EVENTO[e.tipo]}</button></li>)}</ol>}
      </section></>}
  </div>
}
