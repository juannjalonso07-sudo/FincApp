import { useEffect, useMemo, useRef, useState } from 'react'
import { useData } from '../DataProvider'
import { useConfirm } from '../../ui/Dialog'
import { useCosechas, useCuadrillas, useCuadros, useCuras, useEntregas, useFertilizaciones, useFertilizantes, useFincas, useProductos, useRiegos, useRows, useServicios, useServiciosOk, useVerPlata, type Nav } from '../hooks'
import type { Row } from '../../domain/carencia'
import { CATS, CATS_A_MANO, costosTemporada, enPesos, fmtMonto, fmtPlata, gastoDeForm, porUnidad, temporadasCon, vacio, type FormGasto, type Monto, type ResFinca } from '../../domain/costos'
import { etiquetaCuadro } from '../../domain/cuadros'
import { fmtDate, temporada, todayISO } from '../../domain/dates'
import type { CatGasto, Gasto, Moneda } from '../../domain/types'
import type { RiegoCfg } from '../../domain/riego'
import { derivedId, uuidv7 } from '../../lib/ids'
import { CostosHistorico } from '../CostosHistorico'
import { CuadroPicker, Empty, Field, PrecioEnLinea as Precio, nombresCuadros } from '../ui'

const CLAVE_TC = 'fincapp.costos.tc'
const num = (s: string) => { const n = Number(s.trim().replace(/\$|\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return s.trim() && Number.isFinite(n) ? n : null }
const tono = (a: Monto, tc: number | null) => { const p = enPesos(a, tc); const v = p ?? (a.ARS || a.USD || 0); return v > 0 ? 'ok' : v < 0 ? 'bad' : '' }
const FORM_VACIO = (cu: string): FormGasto => ({ cu, cuadros: [], fecha: todayISO(), cat: '', desc: '', monto: '', moneda: 'ARS', nota: '' })

/** Costos y resultado: lo que se gastó en cada cuadro y finca contra lo cosechado y cobrado, por temporada. */
export function Costos({ preset }: Nav) {
  const { store } = useData(), ask = useConfirm(), plata = useVerPlata()   // el Encargado carga gastos pero no ve montos ni totales
  const fincas = useFincas(), cuadros = useCuadros(), curas = useCuras(), { rows: prods, map: productos } = useProductos(), ferts = useFertilizaciones(), { rows: fprods, map: fertilizantes } = useFertilizantes()
  const cosechas = useCosechas(), cuadrillas = useCuadrillas(), riegos = useRiegos(), riegoCfg = useRows<RiegoCfg>('riegocfg'), entregas = useEntregas(), gastos = useRows<Gasto>('gasto'), servicios = useServicios(), serviciosOk = useServiciosOk()
  const datos = useMemo(() => ({ fincas, cuadros, curas, productos, ferts, fertilizantes, cosechas, cuadrillas, riegos, riegoCfg, entregas, gastos, servicios, serviciosOk }), [fincas, cuadros, curas, productos, ferts, fertilizantes, cosechas, cuadrillas, riegos, riegoCfg, entregas, gastos, servicios, serviciosOk])
  const temps = useMemo(() => temporadasCon(datos, todayISO()), [datos])
  const [temp, setTemp] = useState(temporada(todayISO()))
  const res = useMemo(() => costosTemporada(datos, temp), [datos, temp])
  const [tcTxt, setTcTxt] = useState(() => localStorage.getItem(CLAVE_TC) ?? ''), tc = num(tcTxt)
  useEffect(() => { if (tc && tc > 0) localStorage.setItem(CLAVE_TC, tcTxt); else if (!tcTxt.trim()) localStorage.removeItem(CLAVE_TC) }, [tcTxt])
  const hayUSD = [res.costo, res.ingreso].some((a) => a.USD)
  const total = (a: Monto) => { const p = hayUSD && tc ? enPesos(a, tc) : null; return p != null ? fmtPlata(p, 'ARS') : fmtMonto(a) }   // con dólar cargado, todo en pesos

  // ---------- gasto: alta y corrección ----------
  const [f, setF] = useState<FormGasto>(FORM_VACIO(preset?.fincaId ?? '')), [editId, setEditId] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null), saving = useRef(false), formRef = useRef<HTMLElement>(null)
  useEffect(() => { if (!f.cu && fincas[0]) setF((x) => ({ ...x, cu: fincas[0].id })) }, [fincas])   // la lista llega después del primer render
  const finca = fincas.find((x) => x.id === f.cu), deFinca = cuadros.filter((c) => c.f.finca_id === f.cu)
  const nombre = (id: string) => fincas.find((x) => x.id === id)?.f.n ?? '—', cols = (id: string) => fincas.find((x) => x.id === id)?.f.cols ?? 1
  async function guardar() {
    if (saving.current) return
    // Sin ver plata, al corregir el monto viene vacío: si lo deja así, se corrige todo lo demás y el monto queda como estaba.
    const sinMonto = !plata && !!editId && !f.monto.trim()
    const g = gastoDeForm(sinMonto ? { ...f, monto: '1' } : f, todayISO()); if ('error' in g) return setErr(g.error)
    setErr(null); saving.current = true
    try {
      // Al corregir se manda todo: `cuadros: []` vuelve a "toda la finca" y `nota: ''` borra la nota.
      const { monto: _m, moneda: _mo, ...resto } = g.ok
      await store.patch('gasto', editId ?? uuidv7(), { ...(sinMonto ? resto : g.ok), ...(editId ? { nota: g.ok.nota ?? '' } : {}) } as unknown as Record<string, unknown>)
      setOk(`Gasto ${editId ? 'corregido' : 'guardado'}: ${g.ok.desc}${sinMonto ? '' : `, ${fmtPlata(g.ok.monto, g.ok.moneda)}`}.`)
      if (temporada(g.ok.fecha) !== temp) setTemp(temporada(g.ok.fecha))
      setEditId(null); setF({ ...FORM_VACIO(f.cu), cat: g.ok.cat, moneda: g.ok.moneda })
    } finally { saving.current = false }
  }
  function editar(g: Row<Gasto>) {
    setEditId(g.id); setErr(null); setOk(null)
    setF({ cu: g.f.cu, cuadros: g.f.cuadros ?? [], fecha: g.f.fecha, cat: g.f.cat, desc: g.f.desc, monto: plata && g.f.monto != null ? String(g.f.monto).replace('.', ',') : '', moneda: g.f.moneda ?? 'ARS', nota: g.f.nota ?? '' })
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  function cancelar() { setEditId(null); setErr(null); setF(FORM_VACIO(f.cu)) }
  const lista = gastos.filter((g) => temporada(g.f.fecha) === temp).sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : a.f.fecha > b.f.fecha ? -1 : 0))

  const usados = (ids: string[], rows: Row<{ n: string }>[]) => rows.filter((r) => ids.includes(r.id))
  const fz = res.faltan, faltaAlgo = fz.productos.length + fz.fertilizantes.length + fz.riegoSinCosto.length + fz.entregasSinPrecio + fz.cosechasSinTarifa + fz.dosisSinCaldo + fz.serviciosPorAprobar > 0
  const porHa = porUnidad(res.resultado, res.ha), costoKg = porUnidad(res.costo, res.kg)

  const formulario = <>
    <section className="card" ref={formRef}><h2>{editId ? 'Corregir gasto' : 'Cargar un gasto'}</h2>
      {editId && <div className="banner info edicion" role="status"><span>Estás corrigiendo un gasto.</span><button className="btn small ghost" onClick={cancelar}>Cancelar corrección</button></div>}
      {!fincas.length ? <Empty>Primero cargá una finca.</Empty> : <>
        <div className="chips">{fincas.map((x) => <button key={x.id} className={`chip ${f.cu === x.id ? 'on' : ''}`} aria-pressed={f.cu === x.id} onClick={() => setF({ ...f, cu: x.id, cuadros: x.id === f.cu ? f.cuadros : [] })}>{x.f.n}</button>)}</div>
        <Field label="¿En qué fue?"><div className="chips">{CATS_A_MANO.map((k) => [k, CATS[k]] as const).map(([k, v]) => <button key={k} className={`chip ${f.cat === k ? 'on' : ''}`} aria-pressed={f.cat === k} onClick={() => setF({ ...f, cat: k })}>{v}</button>)}</div></Field>
        <div className="two"><Field label="Qué fue"><input value={f.desc} maxLength={80} onChange={(e) => setF({ ...f, desc: e.target.value })} placeholder="Gasoil tractor, poda (4 jornales)…" /></Field>
          <Field label="Fecha"><input type="date" max={todayISO()} value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Field></div>
        <div className="two"><Field label={!plata && editId ? 'Monto total (vacío = no cambia)' : 'Monto total'}><div className="inline"><select aria-label="Moneda" value={f.moneda} onChange={(e) => setF({ ...f, moneda: e.target.value as Moneda })}><option value="ARS">$ pesos</option><option value="USD">US$ dólares</option></select>
          <input inputMode="decimal" value={f.monto} onChange={(e) => setF({ ...f, monto: e.target.value })} placeholder="Ej.: 85000" /></div></Field>
          <Field label="Nota (opcional)"><input value={f.nota} maxLength={200} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="N.º de factura, proveedor…" /></Field></div>
        {deFinca.length > 0 && <><h3>¿Para toda la finca o para algunos cuadros?</h3><p className="muted small">Si no elegís cuadros, el gasto se reparte entre todos según sus hectáreas.</p>
          <CuadroPicker key={f.cu} titulo={`Cuadros de ${finca?.f.n ?? ''}`} cuadros={deFinca} cols={finca?.f.cols ?? 1} sel={f.cuadros} onChange={(cuadros) => setF({ ...f, cuadros })} /></>}
        <p className="muted small">Agroquímicos, fertilizantes, cosecha con cuadrilla, labores de terceros (en Cuadrillas) y riego ya se calculan solos: cargá acá solo lo que no esté en otra pantalla, para no contarlo dos veces.</p>
        {err && <p className="err" role="alert">{err}</p>}{ok && <p className="note ok" role="status">{ok}</p>}
        <button className="btn primary" onClick={() => void guardar()}>{editId ? 'Guardar corrección' : 'Guardar gasto'}</button></>}
    </section>
  </>
  const listaGastos = <>
    <section className="card"><h2>Gastos cargados en {temp}</h2>{lista.length ? <ul className="plain">{lista.map((g) => <li key={g.id} className={`between ${g.id === editId ? 'editando' : ''}`}>
      <span><strong>{fmtDate(g.f.fecha)} · {g.f.desc}</strong>{plata && g.f.monto != null ? <> · {fmtPlata(g.f.monto, g.f.moneda)}</> : null}<br /><small className="muted">{CATS[g.f.cat] ?? 'Otros'} · {nombre(g.f.cu)}{g.f.cuadros?.length ? ` (${nombresCuadros(g.f.cuadros, cuadros, cols(g.f.cu))})` : ' (toda la finca)'}{g.f.nota ? ` · ${g.f.nota}` : ''}</small></span>
      <span className="acciones"><button className="link" aria-label={`Editar el gasto ${g.f.desc}`} onClick={() => editar(g)}>Editar</button>
        <button className="link bad" onClick={async () => { if (await ask({ title: '¿Anular este gasto?', body: 'Deja de contar en los costos. Esta acción queda registrada.', ok: 'Anular', danger: true })) { if (g.id === editId) cancelar(); void store.remove('gasto', g.id) } }}>Anular</button></span></li>)}</ul>
      : <Empty>Todavía no cargaste gastos a mano en esta temporada.</Empty>}</section>
  </>

  if (!plata) return <div className="page costos"><h1>Gastos</h1>
    <p className="muted">Cargá acá los gastos de la finca (gasoil, jornales, repuestos, fletes…). El Dueño ve los montos y los totales; vos ves lo que cargaste para poder corregirlo.</p>
    <Field label="Temporada (julio a junio)"><select value={temp} onChange={(e) => setTemp(e.target.value)}>{temps.map((t) => <option key={t} value={t}>{t}</option>)}</select></Field>
    {formulario}{listaGastos}
  </div>

  return <div className="page costos"><h1>Costos y resultado</h1>
    <p className="muted">Cuánto gastaste y cuánto te dejó cada cuadro y cada finca. Se calcula solo con tus curas, fertilizaciones, cuadrillas, riegos y entregas; sumá a mano el resto (gasoil, poda, fletes, impuestos…).</p>
    <div className="two"><Field label="Temporada (julio a junio)"><select value={temp} onChange={(e) => setTemp(e.target.value)}>{temps.map((t) => <option key={t} value={t}>{t}</option>)}</select></Field>
      {hayUSD && <Field label="Dólar para sumar todo en pesos (opcional)"><input inputMode="decimal" value={tcTxt} onChange={(e) => setTcTxt(e.target.value)} placeholder="Ej.: 1200" /></Field>}</div>

    <div className="tiles">
      <div className="tile"><b>{total(res.costo)}</b><span>costos</span><small>{costoKg && res.kg ? `${total(costoKg)} por kg cosechado` : 'Todo lo cargado en la temporada'}</small></div>
      <div className="tile"><b>{total(res.ingreso)}</b><span>ingresos</span><small>{vacio(res.aCobrar) ? `${res.kg.toLocaleString('es-AR')} kg cosechados` : `Falta cobrar ${fmtMonto(res.aCobrar)}`}</small></div>
      <div className={`tile ${tono(res.resultado, tc) === 'bad' ? 'warn' : ''}`}><b>{total(res.resultado)}</b><span>resultado</span><small>{porHa ? `${total(porHa)} por hectárea` : 'Ingresos menos costos'}</small></div>
    </div>

    {faltaAlgo && <div className="banner warn" role="status"><strong>Para que el número sea completo falta:</strong><ul className="faltan">
      {fz.productos.length > 0 && <li>Precio de {fz.productos.length === 1 ? 'un agroquímico' : `${fz.productos.length} agroquímicos`} que usaste ({usados(fz.productos, prods).map((p) => p.f.n).join(', ')}). Cargalo abajo, en “Precios”.</li>}
      {fz.fertilizantes.length > 0 && <li>Precio de {fz.fertilizantes.length === 1 ? 'un fertilizante' : `${fz.fertilizantes.length} fertilizantes`} ({usados(fz.fertilizantes, fprods).map((p) => p.f.n).join(', ')}).</li>}
      {fz.dosisSinCaldo > 0 && <li>{fz.dosisSinCaldo === 1 ? 'Una cura tiene' : `${fz.dosisSinCaldo} ítems de curas tienen`} la dosis en cc/hl o g/hl sin el volumen de caldo: corregila en Curación para poder calcularla.</li>}
      {fz.riegoSinCosto.length > 0 && <li>Costo del agua por m³ en {fz.riegoSinCosto.map(nombre).join(', ')}.</li>}
      {fz.cosechasSinTarifa > 0 && <li>Pago por bin de las cuadrillas ({fz.cosechasSinTarifa} {fz.cosechasSinTarifa === 1 ? 'cosecha' : 'cosechas'}): cargalo en Cuadrillas.</li>}
      {fz.serviciosPorAprobar > 0 && <li>{fz.serviciosPorAprobar === 1 ? 'Una labor de terceros está' : `${fz.serviciosPorAprobar} labores de terceros están`} por aprobar{vacio(fz.montoPorAprobar) ? '' : ` (${fmtMonto(fz.montoPorAprobar)})`}{fz.serviciosSinTarifa ? `, ${fz.serviciosSinTarifa} sin tarifa` : ''}: no suman hasta que se aprueban. <a href="#/cuadrillas">Ir a Cuadrillas</a>.</li>}
      {fz.entregasSinPrecio > 0 && <li>Precio de {fz.entregasSinPrecio} {fz.entregasSinPrecio === 1 ? 'entrega' : 'entregas'} ({fz.kgSinPrecio.toLocaleString('es-AR')} kg): esos kilos todavía no suman ingresos.</li>}
    </ul></div>}

    {fincas.length > 0 && <CostosHistorico datos={datos} temps={temps} tcHoy={tc && tc > 0 ? tc : null} />}

    {!fincas.length ? <Empty>Primero cargá una finca en “Fincas”.</Empty> : res.fincas.map((F) => <FincaCard key={F.id} F={F} nombre={nombre(F.id)} cuadros={cuadros} cols={cols(F.id)} tc={hayUSD ? tc : null} />)}

    {formulario}{listaGastos}

    <section className="card"><h2>Precios para calcular</h2><p className="muted small">Con el precio de cada producto la app calcula sola lo que costó cada cura y cada fertilización (dosis × hectáreas × precio). Usa el precio de hoy.</p>
      <h3>Agroquímicos</h3>{prods.length ? <ul className="plain">{[...prods].sort((a, b) => a.f.n.localeCompare(b.f.n)).map((p) => <li key={p.id} className="between"><span>{p.f.n}{fz.productos.includes(p.id) && <span className="tagw"> · usado sin precio</span>}</span>
        <Precio valor={p.f.pr} moneda={p.f.prm} unidad={/kg|g\//.test(p.f.u) ? 'kg' : 'L'} onSave={(pr, prm) => void store.patch('producto', p.id, { pr, prm })} /></li>)}</ul> : <Empty>Cargá tus productos en Curación.</Empty>}
      <h3>Fertilizantes</h3>{fprods.length ? <ul className="plain">{[...fprods].sort((a, b) => a.f.n.localeCompare(b.f.n)).map((p) => <li key={p.id} className="between"><span>{p.f.n}{fz.fertilizantes.includes(p.id) && <span className="tagw"> · usado sin precio</span>}</span>
        <Precio valor={p.f.pr} moneda={p.f.prm} unidad={p.f.u === 'L/ha' ? 'L' : 'kg'} onSave={(pr, prm) => void store.patch('fertilizante', p.id, { pr, prm })} /></li>)}</ul> : <Empty>Cargá tus fertilizantes en Fertilización.</Empty>}
      <h3>Agua de riego</h3><p className="muted small">Lo que te cuesta cada m³ regado (canon de riego, luz o gasoil de la bomba). Se multiplica por los m³ de cada riego.</p>
      {fincas.length ? <ul className="plain">{fincas.map((x) => { const id = derivedId(x.id, 'riegocfg'), c = riegoCfg.find((r) => r.id === id)?.f
        return <li key={x.id} className="between"><span>{x.f.n}</span><Precio valor={c?.costoM3} moneda={c?.m3m} unidad="m³" onSave={(costoM3, m3m) => void store.patch('riegocfg', id, { finca_id: x.id, costoM3, m3m })} /></li> })}</ul> : null}
      <p className="muted small">La mano de obra de cosecha sale del pago por bin de cada cuadrilla, las labores de terceros (poda, pulverización, raleo…) de lo aprobado en Cuadrillas, y los ingresos, del precio por kg de cada entrega (en Entregas).</p>
    </section>
  </div>
}

function FincaCard({ F, nombre, cuadros, cols, tc }: { F: ResFinca; nombre: string; cuadros: Row<import('../../domain/types').Cuadro>[]; cols: number; tc: number | null }) {
  const m = (a: Monto) => { const p = tc ? enPesos(a, tc) : null; return p != null ? fmtPlata(p, 'ARS') : fmtMonto(a) }
  const cats = (Object.entries(F.costos) as [CatGasto, Monto][]).map(([k, v]) => ({ k, v, p: enPesos(v, tc) ?? (v.ARS ?? 0) + (v.USD ?? 0) })).sort((a, b) => b.p - a.p)
  const max = Math.max(1, ...cats.map((c) => c.p))
  const nada = vacio(F.costo) && vacio(F.ingreso) && !F.kg
  const orden = (xs: ResFinca['cuadros']) => [...xs].sort((a, b) => { const qa = cuadros.find((c) => c.id === a.id)?.f, qb = cuadros.find((c) => c.id === b.id)?.f; return qa && qb ? (qa.j - qb.j) || (qa.i - qb.i) : 0 })
  return <section className="card"><div className="between"><h2>{nombre}</h2><span className={`pill2 ${tono(F.resultado, tc) === 'bad' ? 'bad' : tono(F.resultado, tc) === 'ok' ? 'ok' : ''}`}>{nada ? 'Sin datos' : `Resultado ${m(F.resultado)}`}</span></div>
    {nada ? <Empty>No hay nada cargado en esta temporada.</Empty> : <>
      <p className="muted small">{F.ha.toLocaleString('es-AR')} ha · {F.kg.toLocaleString('es-AR')} kg cosechados · costos {m(F.costo)} · ingresos {m(F.ingreso)}{!vacio(F.aCobrar) ? ` (falta cobrar ${fmtMonto(F.aCobrar)})` : ''}</p>
      {cats.length > 0 && <ul className="rubros">{cats.map((c) => <li key={c.k}><span>{CATS[c.k]}</span><span className="prog ok" aria-hidden="true"><i style={{ width: `${Math.max(2, (c.p / max) * 100)}%` }} /></span><b>{m(c.v)}</b></li>)}</ul>}
      {!vacio(F.sinRepartir) && <p className="note warn small">{fmtMonto(F.sinRepartir)} no se pudieron repartir por cuadro porque la finca no tiene cuadros con hectáreas.</p>}
      {F.cuadros.length > 0 && <div className="tabla-scroll"><table className="tabla"><thead><tr><th>Cuadro</th><th>ha</th><th>kg</th><th>Costos</th><th>Ingresos</th><th>Resultado</th><th>Por ha</th></tr></thead>
        <tbody>{orden(F.cuadros).map((q) => {
          const c = cuadros.find((x) => x.id === q.id)?.f, ph = porUnidad(q.resultado, q.ha)
          return <tr key={q.id}><th scope="row">{c ? etiquetaCuadro(c, cols) : '—'}{c?.var ? <small className="muted"> {c.var}</small> : null}</th><td>{q.ha.toLocaleString('es-AR')}</td><td>{q.kg.toLocaleString('es-AR')}</td>
            <td>{m(q.costo)}</td><td>{m(q.ingreso)}</td><td className={tono(q.resultado, tc)}>{m(q.resultado)}</td><td className={tono(q.resultado, tc)}>{ph ? m(ph) : '—'}</td></tr>
        })}</tbody></table></div>}
      {F.cuadros.length > 0 && <ul className="cuadros-lista">{orden(F.cuadros).map((q) => { const c = cuadros.find((x) => x.id === q.id)?.f, ph = porUnidad(q.resultado, q.ha)
        return <li key={q.id}><div className="between"><strong>{c ? etiquetaCuadro(c, cols) : '—'}{c?.var ? <small className="muted"> {c.var}</small> : null}</strong><b className={tono(q.resultado, tc)}>{m(q.resultado)}</b></div>
          <small className="muted">{q.ha.toLocaleString('es-AR')} ha · {q.kg.toLocaleString('es-AR')} kg · costos {m(q.costo)} · ingresos {m(q.ingreso)}{ph ? ` · ${m(ph)}/ha` : ''}</small></li> })}</ul>}</>}
  </section>
}
