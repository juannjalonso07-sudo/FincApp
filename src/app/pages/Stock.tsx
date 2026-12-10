import { useEffect, useRef, useState } from 'react'
import { useData } from '../DataProvider'
import { useConfirm } from '../../ui/Dialog'
import { useFertilizantes, useProductos, useStock, type Nav } from '../hooks'
import type { Row } from '../../domain/carencia'
import { numero } from '../../domain/aplicacion'
import { fmtDate, todayISO } from '../../domain/dates'
import { AVISO_VTO_DIAS, CLASES, ajusteParaContar, alertas, cantTexto, clave, formDeMov, formMovVacio, movDeForm, unidadStock, vencido, type Clase, type FormMov, type StockInsumo } from '../../domain/stock'
import type { MovStock } from '../../domain/types'
import { uuidv7 } from '../../lib/ids'
import { Empty, Field } from '../ui'
import { ProductoFoto } from '../productos'

/** Stock del galpón: se cargan las compras (con lote y vencimiento) y lo aplicado en cada cura y fertilización se descuenta solo. */
export function Stock({ go }: Nav) {
  const { store } = useData(), ask = useConfirm(), { st, movs } = useStock()
  const { rows: prods, map: pmap } = useProductos(), { rows: ferts, map: fmap } = useFertilizantes()
  const nombre = (c: Clase, p: string) => (c === 'producto' ? pmap[p]?.n : fmap[p]?.n) ?? 'Insumo quitado'
  const unidad = (c: Clase, p: string) => c === 'producto' ? unidadStock(pmap[p]?.u ?? 'L/ha') : fmap[p]?.u === 'L/ha' ? 'L' : 'kg'
  const hoy = todayISO(), avisos = alertas(st, hoy)

  // ---------- compra o ajuste: alta y corrección ----------
  const [f, setF] = useState<FormMov>(formMovVacio(hoy)), [editId, setEditId] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null), saving = useRef(false), formRef = useRef<HTMLElement>(null)
  const set = (k: keyof FormMov, v: string) => setF((x) => ({ ...x, [k]: v }))
  const opciones = f.clase === 'producto' ? prods : ferts
  useEffect(() => { if (!f.p && opciones[0]) setF((x) => ({ ...x, p: opciones[0].id })) }, [opciones, f.clase])   // la lista llega después del primer render
  async function guardar() {
    if (saving.current) return
    const r = movDeForm(f, todayISO(), !!editId); if ('error' in r) return setErr(r.error)
    setErr(null); saving.current = true
    try {
      await store.patch('movstock', editId ?? uuidv7(), r.ok as unknown as Record<string, unknown>)
      const u = unidad(r.ok.clase, r.ok.p)
      setOk(`${r.ok.tipo === 'compra' ? 'Compra' : 'Ajuste'} ${editId ? 'corregido' : 'guardado'}: ${nombre(r.ok.clase, r.ok.p)}, ${cantTexto(r.ok.cant, u)}${r.ok.lote ? `, lote ${r.ok.lote}` : ''}.`.replace('Compra corregido', 'Compra corregida').replace('Compra guardado', 'Compra guardada'))
      setEditId(null); setF({ ...formMovVacio(todayISO(), r.ok.clase), p: r.ok.p })
    } finally { saving.current = false }
  }
  function editar(m: Row<MovStock>) { setEditId(m.id); setF(formDeMov(m.f)); setErr(null); setOk(null); formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
  function cancelar() { setEditId(null); setF({ ...formMovVacio(todayISO(), f.clase), p: f.p }); setErr(null) }
  const sel = st.get(clave(f.clase, f.p))

  const hist = [...movs].sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : a.f.fecha > b.f.fecha ? -1 : a.id < b.id ? 1 : -1)).slice(0, 30)
  const grupos: [Clase, StockInsumo[]][] = (['producto', 'fertilizante'] as Clase[]).map((c) => [c, [...st.values()].filter((s) => s.clase === c).sort((a, b) => nombre(c, a.p).localeCompare(nombre(c, b.p)))])
  const sinStock = (c: Clase) => (c === 'producto' ? prods : ferts).filter((x) => !st.has(clave(c, x.id))).map((x) => x.f.n)

  return <div className="page"><h1>Stock de insumos</h1>
    <p className="muted">Cargá lo que comprás, con el lote y el vencimiento del envase. Lo que aplicás en cada cura y fertilización se descuenta solo, y la cura toma el lote de acá sin que lo tengas que escribir.</p>
    {avisos.length > 0 && <section className="card"><h2>Para mirar</h2><ul className="plain">{avisos.map((a, i) => <li key={i} className="note warn">
      {a.tipo === 'negativo' ? <><strong>{nombre(a.clase, a.p)}</strong>: se usó más de lo que entró ({cantTexto(a.saldo, a.u)}). Falta cargar una compra o contar lo que hay.</>
        : a.tipo === 'vencido' ? <><strong>{nombre(a.clase, a.p)}</strong>, lote {a.l}: venció el {fmtDate(a.vto!)} y quedan {cantTexto(a.saldo, a.u)}.</>
        : <><strong>{nombre(a.clase, a.p)}</strong>, lote {a.l}: vence el {fmtDate(a.vto!)} y quedan {cantTexto(a.saldo, a.u)}.</>}</li>)}</ul>
      <p className="muted small">Avisamos los lotes que vencen en los próximos {AVISO_VTO_DIAS} días.</p></section>}

    <section className="card"><h2>En el galpón</h2>
      {!st.size && <Empty>Todavía no cargaste compras. Cuando cargues la primera, acá vas a ver cuánto queda de cada producto.</Empty>}
      {grupos.map(([c, xs]) => xs.length > 0 && <div key={c}><h3>{c === 'producto' ? 'Agroquímicos' : 'Fertilizantes'}</h3>
        <ul className="plain stock-lista">{xs.map((s) => <Insumo key={clave(c, s.p)} s={s} nombre={nombre(c, s.p)} foto={c === 'producto' ? pmap[s.p] : fmap[s.p]} def={c === 'producto' ? 'bidon' : 'bolsa'} hoy={hoy}
          onContar={async (contado) => {
            const d = ajusteParaContar(s, contado); if (!d) return
            const conSaldo = s.lotes.filter((l) => l.saldo > 0), m = conSaldo.length === 1 ? conSaldo[0].m : undefined
            await store.patch('movstock', uuidv7(), { fecha: todayISO(), tipo: 'ajuste', clase: c, p: s.p, cant: d, ...(m ? { m } : {}), nota: 'Conteo en el galpón' })
          }} />)}</ul></div>)}
      {(['producto', 'fertilizante'] as Clase[]).map((c) => { const xs = sinStock(c); return xs.length > 0 && st.size > 0 && <p key={c} className="muted small">{c === 'producto' ? 'Agroquímicos' : 'Fertilizantes'} sin stock cargado: {xs.join(', ')}.</p> })}
    </section>

    <section className="card" ref={formRef}><h2>{editId ? `Corregir ${f.tipo === 'compra' ? 'compra' : 'ajuste'}` : f.tipo === 'compra' ? 'Cargar compra' : 'Cargar ajuste'}</h2>
      {editId && <div className="banner info edicion" role="status"><span>Estás corrigiendo un movimiento del <strong>{fmtDate(f.fecha)}</strong>.</span><button className="btn small ghost" onClick={cancelar}>Cancelar corrección</button></div>}
      {!editId && <div className="chips" role="group" aria-label="Qué cargás">{(['compra', 'ajuste'] as const).map((t) => <button key={t} className={`chip ${f.tipo === t ? 'on' : ''}`} aria-pressed={f.tipo === t} onClick={() => set('tipo', t)}>{t === 'compra' ? 'Compra' : 'Ajuste (rotura, devolución, diferencia)'}</button>)}</div>}
      <div className="chips" role="group" aria-label="Tipo de insumo">{(['producto', 'fertilizante'] as Clase[]).map((c) => <button key={c} className={`chip ${f.clase === c ? 'on' : ''}`} aria-pressed={f.clase === c} disabled={!!editId} onClick={() => setF((x) => ({ ...x, clase: c, p: '', m: '' }))}>{CLASES[c]}</button>)}</div>
      {!opciones.length ? <Empty>Primero cargá tus {f.clase === 'producto' ? 'productos en Curación' : 'fertilizantes en Fertilización'}. <button className="link" onClick={() => go(f.clase === 'producto' ? 'curacion' : 'fertilizacion')}>Ir</button></Empty> : <>
        <div className="two">
          <Field label={f.clase === 'producto' ? 'Agroquímico' : 'Fertilizante'}><select value={f.p} onChange={(e) => setF((x) => ({ ...x, p: e.target.value, m: '' }))}>{opciones.map((o) => <option key={o.id} value={o.id}>{o.f.n}</option>)}</select></Field>
          <Field label={f.tipo === 'compra' ? `Cantidad (${unidad(f.clase, f.p)})` : `Diferencia (${unidad(f.clase, f.p)}; negativa si falta)`}><input inputMode="decimal" value={f.cant} onChange={(e) => set('cant', e.target.value)} placeholder={f.tipo === 'compra' ? 'Ej.: 20' : 'Ej.: -1,5'} /></Field>
          {f.tipo === 'compra' && <><Field label="Lote del envase"><input value={f.lote} onChange={(e) => set('lote', e.target.value)} maxLength={40} placeholder="Está impreso en el envase" /></Field>
            <Field label="Vencimiento"><input type="date" value={f.vto} onChange={(e) => set('vto', e.target.value)} /></Field></>}
          {f.tipo === 'ajuste' && sel && sel.lotes.length > 0 && <Field label="Lote (opcional)"><select value={f.m} onChange={(e) => set('m', e.target.value)}><option value="">Sin lote</option>{sel.lotes.map((l) => <option key={l.m} value={l.m}>{l.l}{l.vto ? ` · vence ${fmtDate(l.vto)}` : ''}</option>)}</select></Field>}
          <Field label="Fecha"><input type="date" value={f.fecha} max={hoy} onChange={(e) => set('fecha', e.target.value)} /></Field>
          {f.tipo === 'compra' && <><Field label="Proveedor (opcional)"><input value={f.prov} onChange={(e) => set('prov', e.target.value)} maxLength={80} list="proveedores-stock" /></Field>
            <Field label="Remito o factura (opcional)"><input value={f.doc} onChange={(e) => set('doc', e.target.value)} maxLength={40} placeholder="Ej.: Rto 0001-00012345" /></Field></>}
          <Field label="Nota (opcional)"><input value={f.nota} onChange={(e) => set('nota', e.target.value)} maxLength={200} /></Field>
        </div>
        <datalist id="proveedores-stock">{[...new Set(movs.map((m) => m.f.prov).filter(Boolean))].map((p) => <option key={p} value={p} />)}</datalist>
        {f.tipo === 'compra' && <p className="muted small">El lote y el vencimiento los pide la auditoría (GlobalG.A.P.): con esto, cada cura queda con el lote del envase que se usó.</p>}
        {err && <p className="err" role="alert">{err}</p>}{ok && <p className="ok" role="status">{ok}</p>}
        <div className="quick"><button className="btn primary" onClick={() => void guardar()}>{editId ? 'Guardar corrección' : f.tipo === 'compra' ? 'Guardar compra' : 'Guardar ajuste'}</button></div></>}
    </section>

    <section className="card"><h2>Compras y ajustes</h2>{hist.length ? <ul className="plain">{hist.map((m) => { const u = unidad(m.f.clase, m.f.p)
      return <li key={m.id} className={`between ${m.id === editId ? 'editando' : ''}`}><span><strong>{fmtDate(m.f.fecha)}</strong> · {m.f.tipo === 'compra' ? 'Compra' : 'Ajuste'} · {nombre(m.f.clase, m.f.p)} · {m.f.cant > 0 && m.f.tipo === 'ajuste' ? '+' : ''}{cantTexto(m.f.cant, u)}
        <span className="muted">{m.f.lote ? ` · lote ${m.f.lote}` : ''}{m.f.vto ? ` · vence ${fmtDate(m.f.vto)}` : ''}{m.f.prov ? ` · ${m.f.prov}` : ''}{m.f.doc ? ` · ${m.f.doc}` : ''}{m.f.nota ? ` · ${m.f.nota}` : ''}</span></span>
        <span className="acciones"><button className="link" aria-label={`Editar el movimiento del ${fmtDate(m.f.fecha)}`} onClick={() => editar(m)}>Editar</button>
          <button className="link bad" onClick={async () => { if (await ask({ title: `¿Anular ${m.f.tipo === 'compra' ? 'esta compra' : 'este ajuste'}?`, body: 'Deja de contar en el stock. Las curas que ya tomaron este lote lo conservan.', ok: 'Anular', danger: true })) { if (m.id === editId) cancelar(); void store.remove('movstock', m.id) } }}>Anular</button></span></li> })}</ul>
      : <Empty>Todavía no hay movimientos.</Empty>}</section></div>
}

/** Un insumo del galpón: cuánto queda, de qué lotes, y un botón para contar lo que hay de verdad. */
function Insumo({ s, nombre, foto, def, hoy, onContar }: { s: StockInsumo; nombre: string; foto?: { n: string; foto?: string }; def: 'bidon' | 'bolsa'; hoy: string; onContar(contado: number): Promise<void> }) {
  const [contando, setContando] = useState(false), [t, setT] = useState(''), [err, setErr] = useState<string | null>(null)
  const lotes = s.lotes.filter((l) => l.saldo !== 0)
  async function contar() { const n = numero(t); if (n === undefined || n < 0) return setErr('Escribí cuánto hay (0 o más).'); setErr(null); await onContar(n); setContando(false); setT('') }
  return <li className="stock-item"><div className="between"><span className="prow"><ProductoFoto p={foto} px={40} def={def} /><span><strong>{nombre}</strong>
      <span className="muted small"> · entró {cantTexto(s.entrado + s.ajustes, s.u)} · se usó {cantTexto(s.usado, s.u)}{s.sinCalcular ? ` · ${s.sinCalcular} ${s.sinCalcular === 1 ? 'aplicación' : 'aplicaciones'} sin calcular (falta el caldo o las hectáreas)` : ''}</span></span></span>
    <span className={`pill ${s.saldo < 0 ? 'warn' : 'ok'}`}>Quedan {cantTexto(s.saldo, s.u)}</span></div>
    {lotes.length > 0 && <ul className="plain small">{lotes.map((l) => <li key={l.m} className={vencido(l.vto, hoy) && l.saldo > 0 ? 'note warn' : 'muted'}>Lote {l.l}{l.vto ? ` · vence ${fmtDate(l.vto)}` : ''} · quedan {cantTexto(l.saldo, s.u)}</li>)}</ul>}
    {contando ? <div className="prow"><Field label={`¿Cuánto hay en el galpón? (${s.u})`}><input inputMode="decimal" value={t} autoFocus onChange={(e) => setT(e.target.value)} /></Field>
        <button className="btn small primary" onClick={() => void contar()}>Ajustar</button><button className="btn small ghost" onClick={() => { setContando(false); setErr(null) }}>Cancelar</button></div>
      : <button className="link" onClick={() => setContando(true)}>Contar lo que hay</button>}
    {err && <p className="err" role="alert">{err}</p>}
  </li>
}
