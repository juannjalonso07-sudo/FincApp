import { useMemo, useState } from 'react'
import { useAuth } from '../AuthProvider'
import { useCosechas, useCuadros, useCuras, useEntregas, useFincas, useProductos, useRiegos, useTareas, useTurnos, useMonitoreos, useTrampas, useVerPlata, topEsp, type Nav } from '../hooks'
import { avisosDeHoy, estadoFincas, resumenTemporada, ultimosMovimientos, type Aviso, type DatosInicio } from '../../domain/inicio'
import { fmtDate, todayISO } from '../../domain/dates'
import { Icon } from '../../ui/icons'
import { Fruit, Pill } from '../ui'
import { Clima, type Alerta } from './Clima'
import { useEjemplo } from '../DataProvider'
import { abrirRecorrido } from '../Recorrido'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const saludo = (h: number) => (h < 13 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches')
const money = (v: number, m: string) => `${m === 'USD' ? 'US$' : '$'} ${Math.round(v).toLocaleString('es-AR')}`
const hace = (fecha: string, hoy: string) => (fecha === hoy ? 'Hoy' : fmtDate(fecha).replace(/ \d{4}$/, ''))

/**
 * Inicio: un resumen para abrir la app y saber qué hacer.
 * Orden fijo, de lo más urgente a lo informativo: Para hoy → Clima → ¿Qué se puede cosechar? → Temporada → Últimos movimientos.
 * Cada bloque es una tarjeta independiente, así se pueden sumar otras (p. ej. el asistente) sin reacomodar el resto.
 */
export function Inicio({ go }: Nav) {
  const { org, user } = useAuth()
  const fincas = useFincas(), cuadros = useCuadros(), curas = useCuras(), cosechas = useCosechas(), riegos = useRiegos(), tareas = useTareas(), turnos = useTurnos(), entregas = useEntregas(), { map } = useProductos(), { rows: trampas } = useTrampas(), monitoreos = useMonitoreos()
  const ej = useEjemplo(), plata = useVerPlata()
  const [sel, setSel] = useState<string | null>(null), [clima, setClima] = useState<Alerta[]>([])
  const hoy = todayISO(), ahora = new Date()
  const d: DatosInicio = useMemo(() => ({ hoy, fincas, cuadros, curas, prods: map, cosechas, riegos, tareas, turnos, entregas, trampas, monitoreos }), [hoy, fincas, cuadros, curas, map, cosechas, riegos, tareas, turnos, entregas, trampas, monitoreos])
  const avisos = useMemo(() => avisosDeHoy(d), [d]), filas = useMemo(() => estadoFincas(d), [d]), temp = useMemo(() => resumenTemporada(d), [d]), movs = useMemo(() => ultimosMovimientos(d), [d])

  if (!fincas.length) return <div className="page"><h1>Bienvenido, {org!.name}</h1><div className="card"><h2>Empecemos por tu primera finca</h2><p className="muted">Ponele nombre, elegí qué tiene plantado y cuántos cuadros. Después le cargás curaciones, riegos y cosechas.</p><div className="quick"><button className="btn primary" onClick={() => go('fincas')}>+ Cargar mi finca</button><button className="btn" onClick={abrirRecorrido}>Ver cómo funciona</button></div></div>
    {!ej.activo && <div className="card"><h2>¿Querés verla funcionando primero?</h2><p className="muted">Abrí una finca de ejemplo con cuadros, curas, cosechas y riegos ya cargados. Está aparte de tus datos: no se sube a la nube y la borrás con un toque.</p><button className="btn" onClick={ej.ver}>Ver finca de ejemplo</button></div>}</div>

  const todos: Aviso[] = [...clima.map((a): Aviso => ({ k: a.k, t: a.t, s: a.s, ir: 'inicio', icono: 'sol' })), ...avisos]
  const enCarencia = filas.filter((x) => !x.e.libre).length, cur = filas.find((x) => x.f.id === sel)
  const nombre = user?.name?.split(' ')[0]
  const cobrar = Object.entries(temp.aCobrar)

  return <div className="page wide home-page">
    <header className="pagehead"><div><h1>{saludo(ahora.getHours())}{nombre ? `, ${nombre}` : ''}</h1>
      <p className="muted">{DIAS[ahora.getDay()][0].toUpperCase() + DIAS[ahora.getDay()].slice(1)} {ahora.getDate()} de {MESES[ahora.getMonth()]} · Temporada {temp.temp}</p></div>
      <div className="quick"><button className="btn primary" onClick={() => go('curacion')}>+ Cura</button><button className="btn" onClick={() => go('riego')}>+ Riego</button><button className="btn" onClick={() => go('cosecha')}>+ Cosecha</button></div></header>

    <div className="home">
      <div className="home-col">
        <section className="card home-hoy"><div className="between"><h2>Para hoy</h2>{todos.length > 0 && <span className="pill2">{todos.length}</span>}</div>
          {!todos.length ? <p className="note ok">Todo en orden: no hay nada urgente para hoy.</p>
            : <ul className="avisos">{todos.slice(0, 6).map((a, i) => <li key={i}>
              <button className={`aviso ${a.k}`} onClick={() => a.ir !== 'inicio' && go(a.ir, a.fincaId ? { fincaId: a.fincaId } : undefined)} disabled={a.ir === 'inicio'}>
                <span className="av-i"><Icon n={a.icono} size={18} /></span><span className="av-t"><strong>{a.t}</strong>{a.s && <small>{a.s}</small>}</span>{a.ir !== 'inicio' && <span className="av-go" aria-hidden="true">›</span>}</button></li>)}</ul>}
          {todos.length > 6 && <p className="muted small">Y {todos.length - 6} más. Mirá Tareas, Riego y Entregas.</p>}
        </section>

        <section className="card home-car"><div className="between"><h2>¿Qué se puede cosechar?</h2><Pill k={enCarencia ? 'warn' : 'ok'}>{enCarencia ? `${enCarencia} en carencia` : 'Todo libre'}</Pill></div>
          <p className="muted small">La carencia es la espera obligatoria después de curar. La barra muestra cuánto ya pasó.</p>
          <div className="flist">{filas.map(({ f, e, parcial }) => { const esp = topEsp(cuadros, f.id); return <button key={f.id} className={`frow ${sel === f.id ? 'on' : ''}`} aria-pressed={sel === f.id} onClick={() => setSel(sel === f.id ? null : f.id)}>
            <span className="f-n"><strong>{esp && <Fruit esp={esp} px={18} />}{f.f.n}</strong></span>
            <span className="f-p"><span className={`prog ${e.libre ? 'ok' : 'warn'}`} role="progressbar" aria-valuenow={e.progreso} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${e.progreso}%` }} /></span>
              <span className={`f-s ${e.libre ? 'ok' : 'warn'}`}>{e.libre ? 'Listo para cosechar' : `Faltan ${e.faltan} ${e.faltan === 1 ? 'día' : 'días'} · libre el ${fmtDate(e.L!.fecha)}${parcial ? ` · ${parcial}` : ''}`}</span></span></button> })}</div>
          {cur && <div className="detail"><p>{cur.e.L ? <>Última cura: <strong>{fmtDate(cur.e.L.aplicada)}</strong> con {cur.e.L.producto}. {cur.e.libre ? 'La espera ya terminó.' : <>Libre el <strong>{fmtDate(cur.e.L.fecha)}</strong>.{cur.parcial && <> Solo {cur.parcial} están en carencia: los demás se pueden cosechar.</>}</>}</> : 'Todavía no registraste curaciones en esta finca.'}</p>
            <div className="quick"><button className="btn small" onClick={() => go('curacion', { fincaId: cur.f.id })}>Registrar cura</button><button className="btn small primary" onClick={() => go('cosecha', { fincaId: cur.f.id })}>Cargar cosecha</button></div></div>}
        </section>

        <section className="card home-mov"><h2>Últimos movimientos</h2>
          {!movs.length ? <p className="muted">Todavía no cargaste nada. Empezá con “+ Cura” o “+ Cosecha”.</p>
            : <ul className="movs">{movs.map((m) => <li key={m.id}><button onClick={() => go(m.ir)}><span className="av-i"><Icon n={m.icono} size={16} /></span><span className="av-t"><strong>{m.t}</strong><small>{m.s}</small></span><span className="mv-f">{hace(m.fecha, hoy)}</span></button></li>)}</ul>}
        </section>
      </div>

      <div className="home-col">
        <div className="home-clima"><Clima onAlertas={setClima} /></div>
        <section className="card home-temp"><h2>Temporada {temp.temp}</h2>
          <div className="stats">
            <div><b>{temp.kg.toLocaleString('es-AR')}</b><span>kg cosechados</span></div>
            <div><b>{temp.bines.toLocaleString('es-AR')}</b><span>bines</span></div>
            <div><b>{temp.curas}</b><span>{temp.curas === 1 ? 'cura aplicada' : 'curas aplicadas'}</span></div>
            <div><b>{temp.m3.toLocaleString('es-AR')}</b><span>m³ de riego</span></div>
            {plata && <div className={`wide ${cobrar.length ? 'warn' : ''}`}><b>{cobrar.map(([m, v]) => money(v, m)).join(' + ') || '—'}</b><span>a cobrar de entregas</span></div>}
          </div>
          <button className="btn small ghost" onClick={() => go('reportes')}>Ver reportes</button>
        </section>
      </div>
    </div>
  </div>
}
