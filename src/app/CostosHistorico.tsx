import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { enMoneda, historicoTemporadas, type Datos, type PuntoTemp } from '../domain/costos'
import { etiquetaCuadro } from '../domain/cuadros'
import { temporada, todayISO } from '../domain/dates'
import type { Moneda } from '../domain/types'
import { Field } from './ui'

const CLAVE_TC_TEMP = 'fincapp.costos.tcTemp'   // { "2025/26": 1150, ... } dólar de cada temporada
const MAX_TEMPS = 6
const leerTcs = (): Record<string, number> => { try { const o = JSON.parse(localStorage.getItem(CLAVE_TC_TEMP) ?? '{}'); return o && typeof o === 'object' ? o : {} } catch { return {} } }
const num = (s: string) => { const n = Number(s.trim().replace(/\$|\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return s.trim() && Number.isFinite(n) && n > 0 ? n : null }

/** "$ 1,2 M", "US$ 3.400", "850 kg". */
export function fmtCorto(v: number, unidad: Moneda | 'kg' | 'bins'): string {
  const a = Math.abs(v), s = v < 0 ? '−' : ''
  const n = a >= 1e6 ? `${(a / 1e6).toLocaleString('es-AR', { maximumFractionDigits: a >= 1e7 ? 0 : 1 })} M` : a >= 1e4 ? `${(a / 1e3).toLocaleString('es-AR', { maximumFractionDigits: 0 })} mil` : a.toLocaleString('es-AR', { maximumFractionDigits: a < 10 ? 1 : 0 })
  return unidad === 'ARS' ? `${s}$ ${n}` : unidad === 'USD' ? `${s}US$ ${n}` : `${s}${n} ${unidad}`
}
/** Marcas del eje: 0 y 3 o 4 valores redondos hasta pasar el máximo. */
export function marcas(max: number): number[] {
  if (!(max > 0)) return [0, 1]
  const paso0 = max / 4, p = 10 ** Math.floor(Math.log10(paso0)), paso = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= paso0)!
  const out = [0]; while (out[out.length - 1] < max) out.push(out[out.length - 1] + paso)
  return out
}

export interface Serie { k: string; nombre: string; clase: string; valores: (number | null)[] }
/** Barras agrupadas por temporada, con eje en cero, tooltip al pasar o tocar, y "sin dato" donde falta algo. */
function Barras({ temps, series, unidad, titulo, detalle }: { temps: string[]; series: Serie[]; unidad: Moneda | 'kg' | 'bins'; titulo: string; detalle(i: number): ReactNode }) {
  const [sel, setSel] = useState<number | null>(null), [W, setW] = useState(640), ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = ref.current; if (!el || typeof ResizeObserver === 'undefined') return; const o = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width)))); o.observe(el); return () => o.disconnect() }, [])   // el SVG mide lo mismo que la pantalla: el texto no se achica en el celu
  const H = W < 480 ? 200 : 240, L = 64, R = 4, T = 12, B = 28
  const max = Math.max(0, ...series.flatMap((s) => s.valores.map((v) => v ?? 0))), ticks = marcas(max), top = ticks[ticks.length - 1]
  const y = (v: number) => T + (H - T - B) * (1 - v / top), w = (W - L - R) / temps.length
  const ancho = Math.min(36, (w * 0.7 - 2 * (series.length - 1)) / series.length)
  const x0 = (i: number) => L + i * w + (w - (ancho * series.length + 2 * (series.length - 1))) / 2
  const barra = (x: number, v: number) => { const h = Math.max(0, y(0) - y(v)), r = Math.min(4, h / 2, ancho / 2); return `M${x},${y(0)}V${y(0) - h + r}q0,-${r} ${r},-${r}H${x + ancho - r}q${r},0 ${r},${r}V${y(0)}Z` }
  return <figure className="graf" onPointerLeave={() => setSel(null)}>
    <figcaption>{titulo}</figcaption>
    {series.length > 1 && <ul className="graf-leyenda">{series.map((s) => <li key={s.k}><i className={s.clase} aria-hidden="true" />{s.nombre}</li>)}</ul>}
    <div className="graf-lienzo" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`${titulo}. ${temps.map((t, i) => `${t}: ${series.map((s) => `${s.nombre} ${s.valores[i] == null ? 'sin dato' : fmtCorto(s.valores[i]!, unidad)}`).join(', ')}`).join('. ')}`}>
        {ticks.map((t) => <g key={t} className="graf-eje"><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={t === 0 ? 'cero' : ''} /><text x={L - 8} y={y(t) + 4} textAnchor="end">{fmtCorto(t, unidad)}</text></g>)}
        {temps.map((t, i) => <g key={t}>
          {sel === i && <rect className="graf-foco" x={L + i * w + 2} y={T} width={w - 4} height={H - T - B} rx={6} />}
          {series.map((s, j) => { const v = s.valores[i], x = x0(i) + j * (ancho + 2)
            return v == null ? <text key={s.k} className="graf-sd" x={x + ancho / 2} y={y(0) - 6} textAnchor="middle">s/d</text> : v > 0 ? <path key={s.k} className={s.clase} d={barra(x, v)} /> : null })}
          <text className="graf-x" x={L + i * w + w / 2} y={H - 8} textAnchor="middle">{w < 64 ? t.replace(/^\d\d(\d\d)\//, '$1/') : t}</text>
          <rect className="graf-hit" x={L + i * w} y={0} width={w} height={H} onPointerEnter={() => setSel(i)} onClick={() => setSel(sel === i ? null : i)} />
        </g>)}
      </svg>
      {sel != null && <div className="graf-tip" role="status" style={{ left: `${((L + sel * w + w / 2) / W) * 100}%`, transform: `translateX(${sel === 0 && temps.length > 1 ? '-20%' : sel === temps.length - 1 && temps.length > 1 ? '-80%' : '-50%'})` }}><strong>{temps[sel]}</strong>{detalle(sel)}</div>}
    </div>
  </figure>
}

/** Costo, ingreso y rendimiento por hectárea de cada temporada, para ver si el campo va mejor o peor. */
export function CostosHistorico({ datos, temps, tcHoy }: { datos: Datos; temps: string[]; tcHoy: number | null }) {
  const { fincas, cuadros } = datos
  const [finca, setFinca] = useState(''), [cuadro, setCuadro] = useState('')
  const [moneda, setMoneda] = useState<Moneda>('ARS'), [rinde, setRinde] = useState<'kg' | 'bins'>('kg'), [tabla, setTabla] = useState(false)
  const [tcs, setTcs] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(leerTcs()).map(([k, v]) => [k, String(v).replace('.', ',')])))
  useEffect(() => { const o: Record<string, number> = {}; for (const [k, v] of Object.entries(tcs)) { const n = num(v); if (n) o[k] = n } if (Object.keys(o).length) localStorage.setItem(CLAVE_TC_TEMP, JSON.stringify(o)); else localStorage.removeItem(CLAVE_TC_TEMP) }, [tcs])
  const actual = temporada(todayISO())
  const tcDe = (t: string) => num(tcs[t] ?? '') ?? (t === actual ? tcHoy : null)

  const elegidas = useMemo(() => [...temps].sort().slice(-MAX_TEMPS), [temps])
  const deFinca = cuadros.filter((c) => c.f.finca_id === finca && !c.f.tipo).sort((a, b) => (a.f.j - b.f.j) || (a.f.i - b.f.i))
  const cols = fincas.find((x) => x.id === finca)?.f.cols ?? 1
  const pts: PuntoTemp[] = useMemo(() => historicoTemporadas(datos, elegidas, { finca: finca || null, cuadro: cuadro || null }), [datos, elegidas, finca, cuadro])

  const ha = (p: PuntoTemp) => (p.ha > 0 ? p.ha : null)
  const porHa = (p: PuntoTemp, k: 'costo' | 'ingreso') => { const h = ha(p), v = enMoneda(p[k], moneda, tcDe(p.temporada)); return h && v != null ? v / h : null }
  const costo = pts.map((p) => porHa(p, 'costo')), ingreso = pts.map((p) => porHa(p, 'ingreso'))
  const rend = pts.map((p) => { const h = ha(p); return h ? (rinde === 'kg' ? p.kg : p.bins) / h : null })
  const faltaTc = pts.filter((p) => enMoneda(p.costo, moneda, tcDe(p.temporada)) == null || enMoneda(p.ingreso, moneda, tcDe(p.temporada)) == null).map((p) => p.temporada)
  const sinHa = pts.length > 0 && pts.every((p) => !ha(p))
  const nada = pts.every((p) => !p.kg && !Object.keys(p.costo).length && !Object.keys(p.ingreso).length)
  const f = (v: number | null, u: Moneda | 'kg' | 'bins') => (v == null ? 'sin dato' : fmtCorto(v, u))
  const nombreSel = cuadro ? `el cuadro ${(() => { const c = cuadros.find((x) => x.id === cuadro)?.f; return c ? etiquetaCuadro(c, cols) : '' })()}` : finca ? fincas.find((x) => x.id === finca)?.f.n ?? '' : 'todas tus fincas'
  const conTc = useMemo(() => elegidas.filter((t) => t !== actual || !tcHoy), [elegidas, actual, tcHoy])

  return <section className="card historico"><h2>Entre temporadas</h2>
    <p className="muted small">Cuánto te costó y cuánto te dejó cada hectárea, y cuánto rindió, temporada por temporada (julio a junio). Sirve para ver si el campo va mejor o peor, y si conviene seguir con un cuadro.</p>
    <div className="chips" role="group" aria-label="Qué comparar"><button className={`chip ${!finca ? 'on' : ''}`} aria-pressed={!finca} onClick={() => { setFinca(''); setCuadro('') }}>Todas las fincas</button>
      {fincas.map((x) => <button key={x.id} className={`chip ${finca === x.id ? 'on' : ''}`} aria-pressed={finca === x.id} onClick={() => { setFinca(x.id); setCuadro('') }}>{x.f.n}</button>)}</div>
    <div className="two">
      {finca && deFinca.length > 0 ? <Field label="Cuadro"><select value={cuadro} onChange={(e) => setCuadro(e.target.value)}><option value="">Toda la finca</option>{deFinca.map((c) => <option key={c.id} value={c.id}>{etiquetaCuadro(c.f, cols)}{c.f.var ? ` · ${c.f.var}` : ''}</option>)}</select></Field> : <span />}
      <Field label="Ver la plata en"><div className="seg" role="group"><button className={`chip ${moneda === 'ARS' ? 'on' : ''}`} aria-pressed={moneda === 'ARS'} onClick={() => setMoneda('ARS')}>Pesos</button><button className={`chip ${moneda === 'USD' ? 'on' : ''}`} aria-pressed={moneda === 'USD'} onClick={() => setMoneda('USD')}>Dólares</button></div></Field>
    </div>
    {moneda === 'ARS' && pts.length > 1 && <p className="note small">Ojo: con inflación, en pesos las temporadas viejas se ven más baratas. Para comparar de verdad, mirá en dólares.</p>}

    {nada ? <p className="muted">Todavía no hay costos, ingresos ni cosechas cargados para {nombreSel}.</p> : sinHa ? <p className="muted">Para calcular por hectárea, cargá la superficie de los cuadros en “Fincas”.</p> : <>
      {pts.length < 2 && <p className="note small">Por ahora hay una sola temporada. Desde la próxima vas a ver las barras una al lado de la otra.</p>}
      <Barras temps={elegidas} unidad={moneda} titulo={`Costo e ingreso por hectárea · ${nombreSel}`}
        series={[{ k: 'c', nombre: 'Costo por ha', clase: 'serie-costo', valores: costo }, { k: 'i', nombre: 'Ingreso por ha', clase: 'serie-ingreso', valores: ingreso }]}
        detalle={(i) => { const r = costo[i] != null && ingreso[i] != null ? ingreso[i]! - costo[i]! : null
          return <><span>Costo: {f(costo[i], moneda)}/ha</span><span>Ingreso: {f(ingreso[i], moneda)}/ha</span><span className={r == null ? '' : r < 0 ? 'bad' : 'ok'}>Resultado: {f(r, moneda)}/ha</span>{elegidas[i] === actual && <span className="muted">Temporada en curso: faltan meses por cargar.</span>}</> }} />
      <div className="between graf-pie"><strong>Rendimiento</strong><div className="seg" role="group" aria-label="Unidad del rendimiento"><button className={`chip ${rinde === 'kg' ? 'on' : ''}`} aria-pressed={rinde === 'kg'} onClick={() => setRinde('kg')}>kg por ha</button><button className={`chip ${rinde === 'bins' ? 'on' : ''}`} aria-pressed={rinde === 'bins'} onClick={() => setRinde('bins')}>bins por ha</button></div></div>
      <Barras temps={elegidas} unidad={rinde} titulo={`Cosechado por hectárea (${rinde === 'kg' ? 'kg' : 'bins'}) · ${nombreSel}`}
        series={[{ k: 'r', nombre: rinde === 'kg' ? 'kg por ha' : 'bins por ha', clase: 'serie-rinde', valores: rend }]}
        detalle={(i) => { const p = pts[i], c = costo[i], kgHa = ha(p) ? p.kg / p.ha : 0
          return <><span>{f(rend[i], rinde)}/ha</span><span>{p.kg.toLocaleString('es-AR')} kg · {p.bins.toLocaleString('es-AR')} bins en {p.ha.toLocaleString('es-AR')} ha</span>{c != null && kgHa > 0 && <span>Costo por kg: {fmtCorto(c / kgHa, moneda)}</span>}</> }} />
      {faltaTc.length > 0 && <p className="note warn small">Para {faltaTc.join(', ')} hay plata en {moneda === 'ARS' ? 'dólares' : 'pesos'}: cargá el dólar de esa temporada abajo para poder sumarla (mientras tanto sale “s/d”).</p>}
      <button className="link" aria-expanded={tabla} onClick={() => setTabla(!tabla)}>{tabla ? 'Ocultar la tabla' : 'Ver como tabla'}</button>
      {tabla && <div className="tabla-scroll sola"><table className="tabla"><thead><tr><th>Temporada</th><th>ha</th><th>Costo/ha</th><th>Ingreso/ha</th><th>Resultado/ha</th><th>kg/ha</th><th>bins/ha</th></tr></thead>
        <tbody>{pts.map((p, i) => { const r = costo[i] != null && ingreso[i] != null ? ingreso[i]! - costo[i]! : null, h = ha(p)
          return <tr key={p.temporada}><th scope="row">{p.temporada}</th><td>{p.ha.toLocaleString('es-AR')}</td><td>{f(costo[i], moneda)}</td><td>{f(ingreso[i], moneda)}</td><td className={r == null ? '' : r < 0 ? 'bad' : 'ok'}>{f(r, moneda)}</td><td>{h ? Math.round(p.kg / h).toLocaleString('es-AR') : '—'}</td><td>{h ? (p.bins / h).toLocaleString('es-AR', { maximumFractionDigits: 1 }) : '—'}</td></tr> })}</tbody></table></div>}
    </>}
    {conTc.length > 0 && <details className="graf-tc"><summary>Dólar de cada temporada</summary><p className="muted small">El promedio de la temporada, o el que usaste para vender. Se guarda en este dispositivo. {tcHoy ? `Para ${actual} se usa el que cargaste arriba.` : ''}</p>
      <div className="tc-grid">{conTc.map((t) => <label key={t}><span>{t}</span><input inputMode="decimal" value={tcs[t] ?? ''} placeholder="Ej.: 1100" onChange={(e) => setTcs({ ...tcs, [t]: e.target.value })} aria-invalid={!!(tcs[t]?.trim() && !num(tcs[t]))} /></label>)}</div></details>}
    <p className="muted small">Las hectáreas son las de hoy. Los costos de curas y fertilizaciones usan el precio de hoy de cada producto.</p>
  </section>
}

