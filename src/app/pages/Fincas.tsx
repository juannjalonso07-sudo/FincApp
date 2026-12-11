import { useState, type FormEvent } from 'react'
import { useAuth } from '../AuthProvider'
import { useData } from '../DataProvider'
import { useConfirm } from '../../ui/Dialog'
import { useFincas, usePlano, useRows, type Nav } from '../hooks'
import { ESP, TIPOS_PLANTACION, VARS, condDe, piesDe, plantasHa } from '../../domain/catalog'
import { estadoRut, renspaValido, textoCoord, textoRut, ubicacionFinca } from '../../domain/finca'
import { fmtDate, todayISO } from '../../domain/dates'
import { DEST, type Dest, type Cuadro, type Finca } from '../../domain/types'
import { PLAN_INFO, can, fincasLeft } from '../../plans/plans'
import { uuidv7 } from '../../lib/ids'
import { CeldaCuadro, Empty, Field, Fruit } from '../ui'
import { ELEMENTOS, FORMAS, ICONO_ELEMENTO, MAX_TAM, anchoDe, esCultivo, largoDe, lugarPara, tamanoInicial, textoMedicion, validarHaNeta, validarTamano, type Forma, type TipoElemento } from '../../domain/cuadros'
import { Icon } from '../../ui/icons'
import { MAX_COLS, asignarPlantas, etiquetaCuadro, faltanDatos, nroCuadro, filasNecesarias, lugaresLibres, mover, reacomodar, repartirCuadros, validarAlta, validarReparto, type PlantaAlta } from '../../domain/cuadros'

const YEAR = new Date().getFullYear()
/** Un cultivo en el formulario de finca nueva: `n` vacío = repartir solo. */
interface PlantaForm { esp: string; var: string; n: string; mas?: boolean; anio?: string; cond?: string; tplan?: string; dh?: string; dp?: string }
const nuevaPlanta = (esp: string): PlantaForm => ({ esp, var: '', n: '' })
/** Número escrito con coma o punto; vacío o fuera de rango = undefined. */
const numF = (t: string | undefined, min: number, max: number) => { const n = Number((t ?? '').trim().replace(',', '.')); return (t ?? '').trim() && n >= min && n <= max ? n : undefined }
/** Campos de la finca que se pueden cargar al crearla (los mismos de "Datos de la finca"). */
type DatosNueva = Pick<Finca, 'dom' | 'ha' | 'renspa' | 'rut' | 'rutVto' | 'catastro' | 'irr' | 'casa' | 'galpon' | 'luz'>
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export function Fincas({ go, preset }: Nav) {
  const ask = useConfirm()
  const org = useAuth().org!, { store } = useData(), fincas = useFincas(), cuadros = usePlano(), vars = useRows<{ esp: string; n: string }>('variedad')
  const [sel, setSel] = useState<string | null>(preset?.fincaId ?? null), [brush, setBrush] = useState<string | null>(null), [q, setQ] = useState<string | null>(null)
  const [nf, setNf] = useState({ n: '', dest: 'exportacion' as Dest, cols: '3', rows: '3' }), [plantas, setPlantas] = useState<PlantaForm[]>([nuevaPlanta('durazno')]), [datosN, setDatosN] = useState<DatosNueva>({}), [verDatosN, setVerDatosN] = useState(true), [err, setErr] = useState<Record<string, string>>({}), [note, setNote] = useState<string | null>(null)
  const owner = can.manageFincas(org.role), plano = can.editarPlano(org.role), left = fincasLeft(org.plan, fincas.length)
  const finca = fincas.find((f) => f.id === sel) ?? null
  const mine = finca ? cuadros.filter((c) => c.f.finca_id === finca.id) : []
  const cell = mine.find((c) => c.id === q) ?? null

  async function crear(e: FormEvent) {
    e.preventDefault(); setNote(null); const er: Record<string, string> = {}
    const cols = Number(nf.cols), rows = Number(nf.rows)
    if (nf.n.trim().length < 2) er.n = 'Escribí el nombre de la finca (al menos 2 letras).'
    if (!Number.isInteger(cols) || cols < 1 || cols > 12) er.cols = 'Entre 1 y 12 cuadros de ancho.'
    if (!Number.isInteger(rows) || rows < 1 || rows > 12) er.rows = 'Entre 1 y 12 cuadros de largo.'
    const pa: PlantaAlta[] = plantas.map((p) => ({ esp: p.esp, var: p.var.trim().replace(/\s+/g, ' '), n: p.n.trim() ? Number(p.n) : null }))
    if (!er.cols && !er.rows) { const r = validarReparto(cols * rows, pa); if (r) er.cult = r }
    setErr(er); if (Object.keys(er).length) return
    if (left === 0) return setNote(`Tu plan ${PLAN_INFO[org.plan].name} permite ${PLAN_INFO[org.plan].maxFincas} finca. Pasá al plan Pro para cargar más.`)
    const id = uuidv7()
    const extra = Object.fromEntries(Object.entries(datosN).filter(([, v]) => v !== null && v !== undefined && v !== ''))
    const items = [{ entity: 'finca', id, fields: { n: nf.n.trim().replace(/\s+/g, ' '), dest: nf.dest, cols, rows, ...extra } as Record<string, unknown> }]
    for (const q of asignarPlantas(cols, rows, pa)) {
      const pf = plantas[q.k], anio = numF(pf?.anio, 1951, YEAR + 1), dh = numF(pf?.dh, 0.1, 99), dp = numF(pf?.dp, 0.1, 99), cond = pf?.cond?.trim(), tplan = pf?.tplan?.trim()
      items.push({ entity: 'cuadro', id: uuidv7(), fields: { finca_id: id, i: q.i, j: q.j, ha: 1, esp: q.esp, var: q.var, anio: anio && Number.isInteger(anio) ? anio : YEAR, dens: plantasHa(dh, dp), estado: anio && anio < YEAR - 2 ? 'produccion' : 'joven', nota: '',
        ...(cond ? { cond } : {}), ...(tplan ? { tplan } : {}), ...(dh ? { dh } : {}), ...(dp ? { dp } : {}) } })
    }
    // Variedades escritas a mano: quedan en la biblioteca del productor para los próximos cuadros.
    const nuevas = new Map<string, PlantaAlta>(); for (const p of pa) if (p.var && !libDe(p.esp).some((n) => norm(n) === norm(p.var))) nuevas.set(`${p.esp}:${norm(p.var)}`, p)
    for (const p of nuevas.values()) items.push({ entity: 'variedad', id: uuidv7(), fields: { esp: p.esp, n: p.var } })
    await store.patchMany(items)
    setNf({ ...nf, n: '' }); setPlantas([nuevaPlanta(plantas[0]?.esp ?? 'durazno')]); setDatosN({}); setSel(id); setQ(null)
    // Llevar a la finca recién creada: ahí se completan sus datos y los de cada cuadro.
    setTimeout(() => document.getElementById('finca-sel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
  }
  const paint = async (c: { id: string; f: Cuadro }) => {
    if (brush && esCultivo(c.f)) await store.patch('cuadro', c.id, { esp: brush, estado: c.f.estado === 'vacio' ? 'joven' : c.f.estado, ...(c.f.esp === brush ? {} : { var: '', pie: '' }) })
    else setQ(c.id === q ? null : c.id)
  }
  async function moverCuadro(id: string, di: number, dj: number) {
    if (!finca) return
    const ps = mover(mine, id, di, dj, finca.f.cols); if (!ps.length) return
    const filas = Math.max(finca.f.rows, filasNecesarias(mine.map((c) => ({ ...c.f, ...ps.find((p) => p.id === c.id) }))))
    await store.patchMany([...ps.map((p) => ({ entity: 'cuadro', id: p.id, fields: { i: p.i, j: p.j } })), ...(filas !== finca.f.rows ? [{ entity: 'finca', id: finca.id, fields: { rows: filas } }] : [])])
  }
  async function quitarCuadro(c: { id: string; f: Cuadro }) {
    if (!finca) return
    if (c.f.tipo) { if (!(await ask({ title: `¿Quitar “${c.f.nom?.trim() || ELEMENTOS[c.f.tipo as TipoElemento] || 'el elemento'}” del plano?`, body: 'Es solo parte del dibujo de la finca: no se pierde ningún registro.', ok: 'Quitar', danger: true }))) return; setQ(null); await store.remove('cuadro', c.id); return }
    if (!(await ask({ title: `¿Quitar ${etiquetaCuadro(c.f, finca.f.cols).toLowerCase().startsWith('cuadro') ? `el ${etiquetaCuadro(c.f, finca.f.cols).toLowerCase()}` : `“${etiquetaCuadro(c.f, finca.f.cols)}”`}?`, body: 'Queda un hueco en la grilla. Las curas y cosechas que ya cargaste en ese cuadro siguen en el historial.', ok: 'Quitar cuadro', danger: true }))) return
    setQ(null); await store.remove('cuadro', c.id)
  }
  const cultivos = mine.filter((c) => esCultivo(c.f)), ha = cultivos.reduce((s, c) => s + (Number(c.f.ha) || 0), 0)
  /** Cambia el tamaño o la forma de un cuadro o elemento; si crece hacia abajo, la grilla suma filas. */
  async function cambiarTamano(c: { id: string; f: Cuadro }, w: number, h: number): Promise<string | null> {
    if (!finca) return null
    const e = validarTamano(mine, c.id, w, h, finca.f.cols); if (e) return e
    const filas = Math.max(finca.f.rows, filasNecesarias(mine.map((x) => (x.id === c.id ? { ...x.f, w, h } : x.f))))
    await store.patchMany([{ entity: 'cuadro', id: c.id, fields: { w, h } }, ...(filas !== finca.f.rows ? [{ entity: 'finca', id: finca.id, fields: { rows: filas } }] : [])])
    return null
  }
  async function agregarElemento(t: TipoElemento) {
    if (!finca) return
    const { w, h } = tamanoInicial(t, finca.f.cols), p = lugarPara(mine, w, h, finca.f.cols), id = uuidv7()
    const filas = Math.max(finca.f.rows, p.j + h)
    await store.patchMany([{ entity: 'cuadro', id, fields: { finca_id: finca.id, i: p.i, j: p.j, w, h, tipo: t, nom: '', ha: 0, esp: '', var: '', anio: YEAR, dens: null, estado: 'vacio', nota: '' } },
      ...(filas !== finca.f.rows ? [{ entity: 'finca', id: finca.id, fields: { rows: filas } }] : [])])
    setBrush(null); setQ(id)
  }
  const libDe = (esp: string) => [...new Set([...(VARS[esp] ?? []), ...vars.filter((v) => v.f.esp === esp).map((v) => v.f.n)])]
  const totalNueva = (Number(nf.cols) || 0) * (Number(nf.rows) || 0)
  const reparto = repartirCuadros(totalNueva, plantas.map((p) => (p.n.trim() ? Number(p.n) : null)))
  const setPlanta = (k: number, p: Partial<PlantaForm>) => setPlantas(plantas.map((x, i) => (i === k ? { ...x, ...p } : x)))
  const tocarCultivo = (esp: string) => setPlantas(plantas.some((p) => p.esp === esp) ? plantas.filter((p) => p.esp !== esp) : [...plantas, nuevaPlanta(esp)])

  return <div className="page wide"><h1>Fincas y cuadros</h1><p className="muted">Armá tu finca como una grilla: cada cuadro tiene su cultivo, variedad, pie, conducción y año de plantación.</p>
    <div className="list">{fincas.length === 0 && <Empty>Todavía no cargaste ninguna finca.</Empty>}
      {fincas.map((f) => <div key={f.id} className={`row clickable ${sel === f.id ? 'on' : ''}`} onClick={() => { setSel(f.id); setQ(null) }}><strong>{f.f.n}</strong><span className="muted">{DEST[f.f.dest]}</span>{(() => { const r = estadoRut(f.f.rutVto, todayISO()); return r && r.estado !== 'vigente' ? <span className={`pill2 ${r.estado === 'vencido' ? 'bad' : 'warn'}`}>{textoRut(r)}</span> : null })()}
        {owner && <button className="link bad" onClick={async (e) => { e.stopPropagation(); if (await ask({ title: `¿Quitar la finca “${f.f.n}”?`, body: 'Se quitan también sus cuadros. Las curas, riegos y cosechas cargadas quedan en el historial.', ok: 'Quitar finca', danger: true })) { void store.remove('finca', f.id); cuadros.filter((c) => c.f.finca_id === f.id).forEach((c) => void store.remove('cuadro', c.id)); setSel(null) } }}>Quitar</button>}</div>)}</div>

    {finca && <section className="card" id="finca-sel"><div className="between"><div><h2>{finca.f.n}</h2><p className="muted">{cultivos.length} cuadros · {ha.toLocaleString('es-AR')} ha{mine.length > cultivos.length ? ` · ${mine.length - cultivos.length} ${mine.length - cultivos.length === 1 ? 'elemento' : 'elementos'} en el plano` : ''}</p></div></div>
      <DatosFinca key={`d${finca.id}`} finca={finca} owner={owner} mensura={plano} haCuadros={ha} onMapa={() => go('mapa', { fincaId: finca.id })} />
      <p className="muted small">Elegí un cultivo para “pintar” cuadros con un toque, o tocá un cuadro para editar su variedad.</p>
      <div className="chips" role="group" aria-label="Pincel de cultivo"><button className={`chip ${brush === null ? 'on' : ''}`} onClick={() => setBrush(null)}>Editar cuadro</button>
        {Object.keys(ESP).map((k) => <button key={k} className={`chip ${brush === k ? 'on' : ''}`} aria-pressed={brush === k} onClick={() => setBrush(k)}><Fruit esp={k} px={16} />{ESP[k].n}</button>)}</div>
      <div className="grid" style={{ gridTemplateColumns: `repeat(${finca.f.cols}, minmax(56px, 1fr))` }}>
        {mine.map((c) => { const t = c.f.tipo as TipoElemento | undefined, lugar = { gridColumn: `${c.f.i + 1} / span ${Math.min(anchoDe(c.f), finca.f.cols)}`, gridRow: `${c.f.j + 1} / span ${largoDe(c.f)}` }, forma = c.f.forma && c.f.forma !== 'rect' ? `forma-${c.f.forma}` : ''
          return t ? <button key={c.id} data-elem={c.id} className={`cell elem elem-${t} ${forma} ${q === c.id ? 'on' : ''}`} style={lugar} onClick={() => setQ(c.id === q ? null : c.id)} aria-label={`${c.f.nom?.trim() || ELEMENTOS[t] || 'Elemento'} (${ELEMENTOS[t] ?? 'elemento del plano'})`}>
              <Icon n={ICONO_ELEMENTO[t] ?? 'otro'} size={20} /><small>{c.f.nom?.trim() || ELEMENTOS[t] || 'Elemento'}</small></button>
            : <button key={c.id} data-cell={c.id} className={`cell ${forma} ${q === c.id ? 'on' : ''}`} style={{ ...lugar, background: `color-mix(in srgb, ${(ESP[c.f.esp] ?? ESP.otro).c} 28%, var(--surface))` }} onClick={() => void paint(c)} aria-label={`${etiquetaCuadro(c.f, finca.f.cols)}, ${ESP[c.f.esp]?.n ?? 'sin cultivo'} ${c.f.var}`}>
              <CeldaCuadro c={c.f} cols={finca.f.cols} fruta={22} /></button> })}</div>
      {owner && <div className="plano-add"><span className="muted small">Agregar al plano:</span><div className="chips" role="group" aria-label="Agregar al plano">{(Object.keys(ELEMENTOS) as TipoElemento[]).map((t) => <button key={t} type="button" className="chip" onClick={() => void agregarElemento(t)}><Icon n={ICONO_ELEMENTO[t]} size={16} />{ELEMENTOS[t]}</button>)}</div></div>}
      {cell && cell.f.tipo && <ElementoEditor key={cell.id} c={cell} owner={owner} onClose={() => setQ(null)} onTamano={(w, h) => cambiarTamano(cell, w, h)} onMove={(di, dj) => void moverCuadro(cell.id, di, dj)} onRemove={() => void quitarCuadro(cell)} cols={finca.f.cols} />}
      {cell && !cell.f.tipo && <CuadroEditor key={cell.id} datos={can.editCuadroDatos(org.role)} plano={plano} certifica={can.certificarMedicion(org.role)} onTamano={(w, h) => cambiarTamano(cell, w, h)} c={cell} cols={finca.f.cols} owner={owner} lib={vars.map((v) => v.f).filter((v) => v.esp === cell.f.esp).map((v) => v.n)} onClose={() => setQ(null)} onHistorial={() => go('cuadro', { fincaId: finca.id, cuadroId: cell.id })}
        onMove={(di, dj) => void moverCuadro(cell.id, di, dj)} onRemove={() => void quitarCuadro(cell)} />}
      <DatosCuadros key={`dc${finca.id}`} cultivos={cultivos} cols={finca.f.cols} sel={q} onEditar={(id) => { setBrush(null); setQ(id); setTimeout(() => document.getElementById('cuadro-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) }} onHistorial={(id) => go('cuadro', { fincaId: finca.id, cuadroId: id })} />
      {owner && <OrganizarCuadros key={finca.id} finca={finca} mine={mine} />}
    </section>}

    {owner ? <form className="card" onSubmit={crear} noValidate><h2>Nueva finca</h2>
      <Field label="Nombre" error={err.n}><input value={nf.n} onChange={(e) => setNf({ ...nf, n: e.target.value })} aria-invalid={!!err.n} /></Field>
      <Field label="¿Qué tiene plantado? Elegí uno o varios (podés cambiar cada cuadro después)"><div className="chips">{Object.keys(ESP).map((k) => { const on = plantas.some((p) => p.esp === k); return <button type="button" key={k} className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => tocarCultivo(k)}><Fruit esp={k} px={16} />{ESP[k].n}</button> })}</div></Field>
      {plantas.length > 0 && <div className="plantas-alta" role="group" aria-label="Variedad y cuadros de cada cultivo">{plantas.map((p, k) => <div key={k} className="planta-alta">
        <span className="pa-n"><Fruit esp={p.esp} px={18} /><strong>{ESP[p.esp]?.n}</strong></span>
        <label className="field pa-var"><span>Variedad</span><input list={`va-${p.esp}`} value={p.var} maxLength={60} onChange={(e) => setPlanta(k, { var: e.target.value })} placeholder={`Elegí o escribí${(VARS[p.esp] ?? [])[0] ? ` (ej.: ${VARS[p.esp][0]})` : ''}`} /><datalist id={`va-${p.esp}`}>{libDe(p.esp).map((n) => <option key={n} value={n} />)}</datalist></label>
        <label className="field pa-cant"><span>Cuadros</span><input inputMode="numeric" value={p.n} placeholder={reparto[k] > 0 ? String(reparto[k]) : ''} onChange={(e) => setPlanta(k, { n: e.target.value.replace(/\D/g, '') })} aria-label={`Cuadros de ${ESP[p.esp]?.n}${p.var ? ` ${p.var}` : ''}`} /></label>
        <span className="pa-acc"><button type="button" className="link" onClick={() => setPlantas([...plantas.slice(0, k + 1), nuevaPlanta(p.esp), ...plantas.slice(k + 1)])}>+ Otra variedad</button>
          <button type="button" className="link" aria-expanded={!!p.mas} onClick={() => setPlanta(k, { mas: !p.mas })}>{p.mas ? '− Menos datos' : '+ Año, conducción y marco'}</button>
          <button type="button" className="link bad" aria-label={`Quitar ${ESP[p.esp]?.n}${p.var ? ` ${p.var}` : ''}`} onClick={() => setPlantas(plantas.filter((_, i) => i !== k))}>Quitar</button></span>
        {p.mas && <div className="pa-mas" role="group" aria-label={`Datos de los cuadros de ${ESP[p.esp]?.n}${p.var ? ` ${p.var}` : ''}`}>
          <label className="field"><span>Año de plantación</span><input inputMode="numeric" value={p.anio ?? ''} placeholder={String(YEAR)} onChange={(e) => setPlanta(k, { anio: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></label>
          <label className="field"><span>Conducción</span><input list={`pc-${k}`} value={p.cond ?? ''} maxLength={60} placeholder={condDe(p.esp)[0] ? `Ej.: ${condDe(p.esp)[0]}` : ''} onChange={(e) => setPlanta(k, { cond: e.target.value })} /><datalist id={`pc-${k}`}>{condDe(p.esp).map((o) => <option key={o} value={o} />)}</datalist></label>
          <label className="field"><span>Tipo de plantación</span><input list={`pt-${k}`} value={p.tplan ?? ''} maxLength={60} placeholder="Ej.: Tradicional" onChange={(e) => setPlanta(k, { tplan: e.target.value })} /><datalist id={`pt-${k}`}>{TIPOS_PLANTACION.map((o) => <option key={o} value={o} />)}</datalist></label>
          <label className="field"><span>Entre hileras (m)</span><input inputMode="decimal" value={p.dh ?? ''} placeholder="Ej.: 4" onChange={(e) => setPlanta(k, { dh: e.target.value })} /></label>
          <label className="field"><span>Entre plantas (m)</span><input inputMode="decimal" value={p.dp ?? ''} placeholder="Ej.: 2" onChange={(e) => setPlanta(k, { dp: e.target.value })} /></label>
          {plantasHa(numF(p.dh, 0.1, 99), numF(p.dp, 0.1, 99)) && <p className="muted small">Unas {plantasHa(numF(p.dh, 0.1, 99), numF(p.dp, 0.1, 99))!.toLocaleString('es-AR')} plantas por hectárea.</p>}
          <p className="muted small">Se copia a todos los cuadros de {ESP[p.esp]?.n.toLowerCase()}{p.var ? ` ${p.var}` : ''}. Hileras, pie y vivero se cargan en cada cuadro.</p></div>}</div>)}
        <p className="muted small">{plantas.length > 1 ? `Los ${totalNueva} cuadros se reparten entre los cultivos; cambiá los números si querés otra cuenta.` : 'Si no sabés la variedad, dejala vacía y la cargás después en cada cuadro.'} Una variedad que no está en la lista se guarda en tu biblioteca.</p></div>}
      {err.cult && <p className="err" role="alert">{err.cult}</p>}
      <div className="two"><Field label="Cuadros de ancho" error={err.cols}><input inputMode="numeric" value={nf.cols} onChange={(e) => setNf({ ...nf, cols: e.target.value })} /></Field><Field label="Cuadros de largo" error={err.rows}><input inputMode="numeric" value={nf.rows} onChange={(e) => setNf({ ...nf, rows: e.target.value })} /></Field></div>
      <Field label="Destino habitual"><select value={nf.dest} onChange={(e) => setNf({ ...nf, dest: e.target.value as Dest })}>{Object.entries(DEST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <details className="datos-finca" open={verDatosN} onToggle={(e) => setVerDatosN((e.target as HTMLDetailsElement).open)}>
        <summary><strong>Datos de la finca</strong> <span className="muted small">Opcional: domicilio, RENSPA, RUT, catastro, riego… Podés completarlos después.</span></summary>
        <CamposFinca f={datosN} editable set={(p) => setDatosN((d) => ({ ...d, ...p }))} haCuadros={0} /></details>
      {note && <p className="err" role="alert">{note}</p>}<button className="btn primary">Guardar finca</button></form>
      : <p className="muted">Solo el Dueño puede crear o quitar fincas. Vos podés cargar curaciones, riegos y cosechas.</p>}</div>
}

function CuadroEditor({ c, cols, owner, datos, plano, certifica, lib, onClose, onHistorial, onMove, onRemove, onTamano }: { c: { id: string; f: Cuadro }; cols: number; owner: boolean; datos: boolean; plano: boolean; certifica: boolean; lib: string[]; onClose(): void; onHistorial(): void; onMove(di: number, dj: number): void; onRemove(): void; onTamano(w: number, h: number): Promise<string | null> }) {
  const { store } = useData(), [s, setS] = useState(''), [web, setWeb] = useState<string[] | null>(null), [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false), [open, setOpen] = useState(!c.f.var)
  const set = (p: Partial<Cuadro>) => store.patch('cuadro', c.id, (('ha' in p || 'han' in p) && c.f.med ? { ...p, med: null } : p) as Record<string, unknown>)   // cambiar la superficie anula la medición certificada
  const all = [...new Set([...(VARS[c.f.esp] ?? []), ...lib])], hit = all.filter((n) => !s || norm(n).includes(norm(s))), exact = all.some((n) => norm(n) === norm(s))
  const pick = async (n: string, save: boolean) => { if (save && !all.includes(n)) await store.patch('variedad', uuidv7(), { esp: c.f.esp, n }); await set({ var: n }); setOpen(false); setWeb(null) }
  async function buscar() {
    if (!navigator.onLine) { setMsg('Necesitás conexión a internet para cargar una variedad nueva.'); setWeb(null); return }
    setBusy(true); setMsg(null)
    try { const r = await fetch(`https://es.wikipedia.org/w/api.php?action=opensearch&limit=8&format=json&origin=*&search=${encodeURIComponent(`${ESP[c.f.esp]?.n} ${s.trim() || 'variedad'}`)}`); const j = await r.json(); const t = [...new Set<string>((j[1] ?? []).map((x: string) => x.replace(/\s*\(.*\)$/, '')))]; setWeb(t); if (!t.length) setMsg('No encontré resultados. Podés agregarla escribiendo el nombre.') }
    catch { setMsg('No se pudo buscar ahora. Revisá la conexión o agregala escribiendo el nombre.') } finally { setBusy(false) }
  }
  return <div className="editor" id="cuadro-editor"><div className="between"><h3>Editar {etiquetaCuadro(c.f, cols).toLowerCase().startsWith('cuadro') ? etiquetaCuadro(c.f, cols).toLowerCase() : `“${etiquetaCuadro(c.f, cols)}”`}</h3><span className="quick"><button className="btn small" onClick={onHistorial}><Icon n="reportes" size={16} />Ver historial</button><button className="link" onClick={onClose}>Cerrar</button></span></div>
    {owner && <Field label="Nombre del cuadro (opcional)"><input key={`n${c.f.nom ?? ''}`} defaultValue={c.f.nom ?? ''} maxLength={40} placeholder="Ej.: Lote del fondo" onBlur={(e) => { const v = e.target.value.trim().replace(/\s+/g, ' '); if (v !== (c.f.nom ?? '')) void set({ nom: v }) }} /></Field>}
    <div className="two"><Field label="Cultivo"><select disabled={!owner} value={c.f.esp} onChange={(e) => { void set({ esp: e.target.value, var: '', pie: '' }); setOpen(true) }}>{Object.keys(ESP).map((k) => <option key={k} value={k}>{ESP[k].n}</option>)}</select></Field>
      <Field label="Estado"><select value={c.f.estado} onChange={(e) => void set({ estado: e.target.value as Cuadro['estado'] })}><option value="vacio">Vacío</option><option value="joven">Joven</option><option value="produccion">En producción</option></select></Field></div>
    <Field label="Variedad"><div className="inline"><input key={`v${c.f.var}`} list={`vars-${c.id}`} defaultValue={c.f.var} maxLength={60} onBlur={(e) => { const v = e.target.value.trim(); if (v !== c.f.var) void set({ var: v }) }} placeholder={`Ej.: ${(VARS[c.f.esp] ?? [])[0] ?? 'escribí la variedad'}`} /><datalist id={`vars-${c.id}`}>{all.map((n) => <option key={n} value={n} />)}</datalist><button type="button" className="btn small" onClick={() => setOpen(!open)}>{open ? 'Ocultar variedades' : `Ver variedades de ${ESP[c.f.esp]?.n.toLowerCase() ?? 'este cultivo'}`}</button></div></Field>
    {open && <div className="vpick"><label className="field"><span>Buscar variedad de {ESP[c.f.esp]?.n.toLowerCase()}</span><input value={s} onChange={(e) => { setS(e.target.value); setMsg(null); setWeb(null) }} autoComplete="off" placeholder="Escribí parte del nombre" /></label>
      <div className="chips">{hit.map((n) => <button key={n} className="chip" onClick={() => void pick(n, false)}>{n}</button>)}</div>{!hit.length && <p className="muted small">No hay “{s}” en la biblioteca.</p>}
      <div className="quick">{s.trim() && !exact && <button className="btn small primary" onClick={() => void pick(s.trim(), true)}>+ Agregar “{s.trim()}” a mi biblioteca</button>}<button className="btn small" disabled={busy} onClick={() => void buscar()}>{busy ? 'Buscando…' : 'Buscar en internet'}</button></div>
      {msg && <p className="err" role="alert">{msg}</p>}{web && <><div className="chips">{web.map((n) => <button key={n} className="chip" onClick={() => void pick(n, true)}>+ {n}</button>)}</div><p className="muted small">Resultados de Wikipedia. Al tocar uno se guarda en tu biblioteca y queda disponible sin conexión.</p></>}</div>}
    <div className="two"><Field label="Año de plantación"><input disabled={!owner} inputMode="numeric" key={`a${c.f.anio}`} defaultValue={c.f.anio} onBlur={(e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n > 1950 && n <= YEAR + 1) void set({ anio: n }); else e.target.value = String(c.f.anio) }} /></Field>
      <Field label="Superficie bruta (ha)"><input disabled={!plano} inputMode="decimal" key={`h${c.f.ha}`} defaultValue={c.f.ha} onBlur={(e) => { const n = Number(e.target.value.replace(',', '.')); if (n > 0 && n < 10000) void set({ ha: n }); else e.target.value = String(c.f.ha) }} /></Field></div>
    <SuperficieNeta c={c} owner={plano} set={set} />
    <Medicion c={c} certifica={certifica} set={set} />
    <ComoPlantado c={c} owner={datos} set={set} />
    {plano && <TamanoForma c={c} onTamano={onTamano} onForma={(f) => void set({ forma: f })} />}
    {plano ? <div className="between wrap"><div className="quick" role="group" aria-label="Mover el cuadro"><span className="muted small">Mover:</span>
        <button type="button" className="btn small" aria-label="Mover a la izquierda" disabled={c.f.i === 0} onClick={() => onMove(-1, 0)}>←</button>
        <button type="button" className="btn small" aria-label="Mover arriba" disabled={c.f.j === 0} onClick={() => onMove(0, -1)}>↑</button>
        <button type="button" className="btn small" aria-label="Mover abajo" onClick={() => onMove(0, 1)}>↓</button>
        <button type="button" className="btn small" aria-label="Mover a la derecha" disabled={c.f.i + anchoDe(c.f) >= cols} onClick={() => onMove(1, 0)}>→</button></div>
      {owner && <button type="button" className="link bad" onClick={onRemove}>Quitar cuadro</button>}</div>
      : <p className="muted small">El cultivo, el año y el nombre los cambia el Dueño; la superficie y el lugar en el plano, el Dueño o el Agrimensor.</p>}</div>
}

/** Medición certificada por el Agrimensor: quién midió y cuándo. Se anula sola si después alguien cambia la superficie. */
function Medicion({ c, certifica, set }: { c: { id: string; f: Cuadro }; certifica: boolean; set(p: Partial<Cuadro>): unknown }) {
  const user = useAuth().user, m = c.f.med
  const firmar = () => { if (user) void set({ med: { u: user.id, n: user.name?.trim() || user.email || 'Agrimensor', f: todayISO() } }) }
  if (!m && !certifica) return null
  return <div className="field medicion"><span>Medición</span>
    {m ? <p className="small"><span className="pill2 ok">Medida</span> {textoMedicion(c.f)}</p> : <p className="muted small">Todavía sin certificar: la superficie es estimada.</p>}
    {certifica && <button type="button" className="btn small" onClick={firmar}>{m ? 'Volver a certificar con la superficie de hoy' : 'Certificar la medición'}</button>}</div>
}

/** Superficie neta: lo plantado, sin callejones, cabeceras ni acequias. Con ella se calculan las ha tratadas, los totales de caldo y fertilizante, y los kg/ha. */
function SuperficieNeta({ c, owner, set }: { c: { id: string; f: Cuadro }; owner: boolean; set(p: Partial<Cuadro>): unknown }) {
  const [err, setErr] = useState<string | null>(null), bruta = Number(c.f.ha) || 0
  return <Field label="Superficie neta plantada (ha, opcional)" error={err}><input disabled={!owner} inputMode="decimal" key={`hn${c.f.han ?? ''}`} defaultValue={c.f.han ?? ''} placeholder={`Igual a la bruta (${String(bruta).replace('.', ',')})`} aria-invalid={!!err}
    onBlur={(e) => { const t = e.target.value.trim(), n = t ? Number(t.replace(',', '.')) : null, m = validarHaNeta(n, bruta); setErr(m); if (m) return; if ((n ?? null) !== (c.f.han ?? null)) void set({ han: n }) }} />
    <small className="muted">Sin callejones, cabeceras ni acequias. Se usa para las hectáreas tratadas, los totales de caldo y fertilizante, y los kilos por hectárea.</small></Field>
}

/** Tamaño en el plano (casillas de ancho y de largo) y forma. Es solo el dibujo: las hectáreas se cargan aparte. */
function TamanoForma({ c, onTamano, onForma }: { c: { id: string; f: Cuadro }; onTamano(w: number, h: number): Promise<string | null>; onForma(f: Forma): void }) {
  const [err, setErr] = useState<string | null>(null), w = anchoDe(c.f), h = largoDe(c.f), forma = (c.f.forma ?? 'rect') as Forma
  const cambiar = async (nw: number, nh: number) => setErr(await onTamano(nw, nh))
  const paso = (lbl: string, v: number, set: (n: number) => void) => <div className="paso-num" role="group" aria-label={lbl}><span>{lbl}</span>
    <button type="button" className="btn small" aria-label={`${lbl}: una casilla menos`} disabled={v <= 1} onClick={() => set(v - 1)}>−</button><b aria-live="polite">{v}</b>
    <button type="button" className="btn small" aria-label={`${lbl}: una casilla más`} disabled={v >= MAX_TAM} onClick={() => set(v + 1)}>+</button></div>
  return <fieldset className="plantado"><legend>Tamaño y forma en el plano</legend>
    <p className="muted small">Agrandalo para que el plano se parezca a tu finca. Es solo el dibujo: las hectáreas reales se cargan aparte.</p>
    <div className="quick">{paso('Ancho', w, (n) => void cambiar(n, h))}{paso('Largo', h, (n) => void cambiar(w, n))}</div>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="chips" role="group" aria-label="Forma">{(Object.keys(FORMAS) as Forma[]).map((f) => <button type="button" key={f} className={`chip ${forma === f ? 'on' : ''}`} aria-pressed={forma === f} onClick={() => onForma(f)}><i className={`forma-mini forma-${f}`} aria-hidden="true" />{FORMAS[f]}</button>)}</div>
  </fieldset>
}

/** Un elemento del plano (entrada, pasillo, bomba, pileta…): tipo, nombre, tamaño, forma y lugar. No es un cuadro de cultivo. */
function ElementoEditor({ c, cols, owner, onClose, onTamano, onMove, onRemove }: { c: { id: string; f: Cuadro }; cols: number; owner: boolean; onClose(): void; onTamano(w: number, h: number): Promise<string | null>; onMove(di: number, dj: number): void; onRemove(): void }) {
  const { store } = useData(), set = (p: Partial<Cuadro>) => store.patch('cuadro', c.id, p as Record<string, unknown>), t = c.f.tipo as TipoElemento
  return <div className="editor"><div className="between"><h3><Icon n={ICONO_ELEMENTO[t] ?? 'otro'} size={18} /> {c.f.nom?.trim() || ELEMENTOS[t] || 'Elemento del plano'}</h3><button className="link" onClick={onClose}>Cerrar</button></div>
    <p className="muted small">Es parte del dibujo de la finca: no cuenta como cuadro para curas, cosechas, riego ni hectáreas.</p>
    {owner ? <>
      <div className="two"><Field label="Qué es"><select value={t} onChange={(e) => void set({ tipo: e.target.value })}>{(Object.keys(ELEMENTOS) as TipoElemento[]).map((k) => <option key={k} value={k}>{ELEMENTOS[k]}</option>)}</select></Field>
        <Field label="Nombre (opcional)"><input key={`n${c.f.nom ?? ''}`} defaultValue={c.f.nom ?? ''} maxLength={40} placeholder={`Ej.: ${t === 'pileta' ? 'Pileta grande' : t === 'entrada' ? 'Tranquera de la ruta' : ELEMENTOS[t]}`} onBlur={(e) => { const v = e.target.value.trim().replace(/\s+/g, ' '); if (v !== (c.f.nom ?? '')) void set({ nom: v }) }} /></Field></div>
      <TamanoForma c={c} onTamano={onTamano} onForma={(f) => void set({ forma: f })} />
      <div className="between wrap"><div className="quick" role="group" aria-label="Mover"><span className="muted small">Mover:</span>
        <button type="button" className="btn small" aria-label="Mover a la izquierda" disabled={c.f.i === 0} onClick={() => onMove(-1, 0)}>←</button>
        <button type="button" className="btn small" aria-label="Mover arriba" disabled={c.f.j === 0} onClick={() => onMove(0, -1)}>↑</button>
        <button type="button" className="btn small" aria-label="Mover abajo" onClick={() => onMove(0, 1)}>↓</button>
        <button type="button" className="btn small" aria-label="Mover a la derecha" disabled={c.f.i + anchoDe(c.f) >= cols} onClick={() => onMove(1, 0)}>→</button></div>
        <button type="button" className="link bad" onClick={onRemove}>Quitar del plano</button></div></>
      : <p className="muted small">El plano de la finca lo arma el Dueño.</p>}</div>
}

/** Texto libre con sugerencias: se puede tocar una opción o escribir otra. Guarda al salir del campo. */
function Sugerido({ id, label, value, opciones, placeholder, disabled, onSave }: { id: string; label: string; value: string; opciones: string[]; placeholder: string; disabled: boolean; onSave(v: string): void }) {
  const [todas, setTodas] = useState(false), MAX = 8, vis = todas ? opciones : opciones.slice(0, MAX)
  return <Field label={label}><input key={`${id}${value}`} list={id} disabled={disabled} defaultValue={value} maxLength={60} placeholder={placeholder}
      onBlur={(e) => { const v = e.target.value.trim().replace(/\s+/g, ' '); if (v !== value) onSave(v) }} />
    <datalist id={id}>{opciones.map((o) => <option key={o} value={o} />)}</datalist>
    {!disabled && <div className="chips">{vis.map((o) => <button type="button" key={o} className={`chip ${o === value ? 'on' : ''}`} aria-pressed={o === value} onClick={() => onSave(o === value ? '' : o)}>{o}</button>)}
      {opciones.length > MAX && <button type="button" className="chip" onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver todos (${opciones.length})`}</button>}</div>}</Field>
}

/** Cómo está plantado el cuadro: conducción, pie, marco de plantación y vivero. Lo edita el Dueño. */
function ComoPlantado({ c, owner, set }: { c: { id: string; f: Cuadro }; owner: boolean; set(p: Partial<Cuadro>): unknown }) {
  const num = (t: string) => { const n = Number(t.replace(',', '.')); return t.trim() === '' ? null : n > 0 && n < 100 ? n : undefined }
  const guardarMarco = (k: 'dh' | 'dp', input: HTMLInputElement) => {
    const n = num(input.value); if (n === undefined) { input.value = c.f[k] != null ? String(c.f[k]) : ''; return }
    if (n === (c.f[k] ?? null)) return
    const dh = k === 'dh' ? n : c.f.dh, dp = k === 'dp' ? n : c.f.dp
    void set({ [k]: n, dens: plantasHa(dh, dp) ?? (plantasHa(c.f.dh, c.f.dp) ? null : c.f.dens) })   // si las plantas/ha se cargaron a mano, no se pierden
  }
  const dens = plantasHa(c.f.dh, c.f.dp), coma = (n: number | null | undefined) => String(n ?? '').replace('.', ',')
  return <fieldset className="plantado"><legend>Cómo está plantado</legend>
    <Sugerido id={`cond-${c.id}`} label="Sistema de conducción" value={c.f.cond ?? ''} opciones={condDe(c.f.esp)} placeholder="Ej.: espaldero, vaso, parral" disabled={!owner} onSave={(v) => void set({ cond: v })} />
    <Sugerido id={`pie-${c.id}`} label="Pie (portainjerto)" value={c.f.pie ?? ''} opciones={piesDe(c.f.esp)} placeholder="Ej.: franco, GF 677" disabled={!owner} onSave={(v) => void set({ pie: v })} />
    <div className="two"><Field label="Distancia entre hileras (m)"><input disabled={!owner} inputMode="decimal" key={`dh${c.f.dh ?? ''}`} defaultValue={coma(c.f.dh)} placeholder="Ej.: 4" onBlur={(e) => guardarMarco('dh', e.target)} /></Field>
      <Field label="Distancia entre plantas (m)"><input disabled={!owner} inputMode="decimal" key={`dp${c.f.dp ?? ''}`} defaultValue={coma(c.f.dp)} placeholder="Ej.: 2" onBlur={(e) => guardarMarco('dp', e.target)} /></Field></div>
    {dens && <p className="muted small">Marco {coma(c.f.dh)} × {coma(c.f.dp)} m: unas {dens.toLocaleString('es-AR')} plantas por hectárea{c.f.ha && c.f.ha !== 1 ? `, ${Math.round(dens * c.f.ha).toLocaleString('es-AR')} en el cuadro` : ''}.</p>}
    <Sugerido id={`tplan-${c.id}`} label="Tipo de plantación" value={c.f.tplan ?? ''} opciones={TIPOS_PLANTACION} placeholder="Ej.: tradicional, alta densidad, tresbolillo" disabled={!owner} onSave={(v) => void set({ tplan: v })} />
    <div className="two"><Field label="Cantidad de hileras"><input disabled={!owner} inputMode="numeric" key={`hil${c.f.hil ?? ''}`} defaultValue={c.f.hil ?? ''} placeholder="Ej.: 40"
        onBlur={(e) => { const t = e.target.value.trim(), n = Number(t); if (!t) { if (c.f.hil != null) void set({ hil: null }); return } if (Number.isInteger(n) && n > 0 && n < 10000) { if (n !== c.f.hil) void set({ hil: n }) } else e.target.value = c.f.hil != null ? String(c.f.hil) : '' }} /></Field>
      <Field label="Plantas por hectárea"><input disabled={!owner || !!dens} inputMode="numeric" key={`dens${c.f.dens ?? ''}${dens ?? ''}`} defaultValue={dens ?? c.f.dens ?? ''} placeholder="Ej.: 1250"
        onBlur={(e) => { if (dens) return; const t = e.target.value.trim().replace(/\./g, ''), n = Number(t); if (!t) { if (c.f.dens != null) void set({ dens: null }); return } if (Number.isInteger(n) && n > 0 && n < 100000) { if (n !== c.f.dens) void set({ dens: n }) } else e.target.value = c.f.dens != null ? String(c.f.dens) : '' }} /></Field></div>
    {dens ? <p className="muted small">Las plantas por hectárea salen del marco; para cargarlas a mano, borrá las distancias.</p> : null}
    <Field label="Vivero donde se compraron las plantas"><input disabled={!owner} key={`viv${c.f.viv ?? ''}`} defaultValue={c.f.viv ?? ''} maxLength={80} placeholder="Ej.: el nombre del vivero"
      onBlur={(e) => { const v = e.target.value.trim().replace(/\s+/g, ' '); if (v !== (c.f.viv ?? '')) void set({ viv: v }) }} /></Field>
  </fieldset>
}

/** Agregar muchos cuadros de una ("Añadir 15 cuadros de ciruela") y cambiar cuántos entran por fila. Solo el Dueño. */
/** Datos de la finca: domicilio, hectáreas, ubicación, RENSPA, RUT con su vencimiento, catastro, derecho de riego y si tiene casa, galpón y luz. Los edita el Dueño. */
function DatosFinca({ finca, owner, mensura, haCuadros, onMapa }: { finca: { id: string; f: Finca }; owner: boolean; mensura: boolean; haCuadros: number; onMapa(): void }) {
  const { store } = useData(), f = finca.f, set = (p: Partial<Finca>) => store.patch('finca', finca.id, p as Record<string, unknown>)
  const cargados = [f.dom, f.renspa, f.rut, f.rutVto, f.catastro, f.irr].filter((x) => x?.trim()).length + [f.casa, f.galpon, f.luz].filter((x) => x != null).length
  const [open, setOpen] = useState(cargados === 0 && owner)
  const rut = estadoRut(f.rutVto, todayISO())
  return <details className="datos-finca" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
    <summary><strong>Datos de la finca</strong> <span className="muted small">{cargados ? `${cargados} de 9 cargados` : 'RENSPA, RUT, catastro, riego…'}</span>
      {rut && rut.estado !== 'vigente' && <span className={`pill2 ${rut.estado === 'vencido' ? 'bad' : 'warn'}`}>{textoRut(rut)}</span>}</summary>
    <CamposFinca f={f} editable={owner} mensura={mensura} set={(p) => void set(p)} haCuadros={haCuadros} onMapa={onMapa} />
  </details>
}

/** Los campos de "Datos de la finca". Sirve para una finca ya guardada y para el alta (sin finca todavía no hay ubicación). */
function CamposFinca({ f, editable, mensura = editable, set, haCuadros, onMapa }: { f: Partial<Finca>; editable: boolean; mensura?: boolean; set(p: Partial<Finca>): void; haCuadros: number; onMapa?(): void }) {
  const [warnRenspa, setWarnRenspa] = useState(false), owner = editable
  const rut = estadoRut(f.rutVto, todayISO()), u = f.n ? ubicacionFinca(f as Finca) : null
  const texto = (k: 'dom' | 'renspa' | 'rut' | 'catastro' | 'irr', label: string, ph: string, max = 60, extra?: (v: string) => void) =>
    <Field label={label}><input disabled={!(owner || (mensura && k === 'catastro'))} key={`${k}${f[k] ?? ''}`} defaultValue={f[k] ?? ''} maxLength={max} placeholder={ph}
      onBlur={(e) => { const v = e.target.value.trim().replace(/\s+/g, ' '); extra?.(v); if (v !== (f[k] ?? '')) set({ [k]: v }) }} /></Field>
  const siNo = (k: 'casa' | 'galpon' | 'luz', label: string) => <div className="field"><span>{label}</span><div className="chips" role="group" aria-label={label}>
    {([true, false] as const).map((b) => <button type="button" key={String(b)} disabled={!owner} className={`chip ${f[k] === b ? 'on' : ''}`} aria-pressed={f[k] === b} onClick={() => set({ [k]: f[k] === b ? null : b })}>{b ? 'Sí' : 'No'}</button>)}</div></div>
  return <div className="datos-grid">
      {texto('dom', 'Domicilio', 'Ej.: Ruta 7 km 1050, Rivadavia, Mendoza', 120)}
      <div className="two"><Field label="Hectáreas totales"><input disabled={!mensura} inputMode="decimal" key={`ha${f.ha ?? ''}`} defaultValue={f.ha != null ? String(f.ha).replace('.', ',') : ''} placeholder={haCuadros ? `Los cuadros suman ${haCuadros.toLocaleString('es-AR')}` : 'Ej.: 12,5'}
          onBlur={(e) => { const t = e.target.value.trim(), n = Number(t.replace(',', '.')); if (!t) { if (f.ha != null) set({ ha: null as unknown as number }); return } if (n > 0 && n < 100000) { if (n !== f.ha) set({ ha: n }) } else e.target.value = f.ha != null ? String(f.ha).replace('.', ',') : '' }} /></Field>
        <div className="field"><span>Ubicación satelital</span>{!onMapa ? <span className="muted small coord">La marcás en el Mapa después de guardar la finca.</span>
          : u ? <span className="coord">{textoCoord(u)} <button type="button" className="link" onClick={onMapa}>Ver en el mapa</button></span>
          : <button type="button" className="btn small" onClick={onMapa}>Marcala en el mapa</button>}</div></div>
      {onMapa && !f.geo?.length && <p className="muted small">Si dibujás el contorno en el Mapa, las hectáreas se calculan solas.</p>}
      <div className="two">{texto('renspa', 'RENSPA (SENASA)', 'Ej.: 13.012.0.00456/00', 30, (v) => setWarnRenspa(!!v && !renspaValido(v)))}
        {texto('catastro', 'Número de catastro', 'Ej.: 10-99-00-1200-123456', 60)}</div>
      {warnRenspa && <p className="muted small">El RENSPA suele tener la forma 13.012.0.00456/00. Revisalo; igual quedó guardado.</p>}
      <div className="two">{texto('rut', 'RUT (Registro Único de Tierras)', 'Número de inscripción', 40)}
        <Field label="Vencimiento del RUT"><input type="date" disabled={!owner} key={`rv${f.rutVto ?? ''}`} defaultValue={f.rutVto ?? ''} onBlur={(e) => { const v = e.target.value; if (v !== (f.rutVto ?? '')) set({ rutVto: v }) }} /></Field></div>
      {rut && rut.estado !== 'vigente' && <p className={rut.estado === 'vencido' ? 'err' : 'muted small'} role="status">{rut.estado === 'vencido' ? `Venció el ${fmtDate(f.rutVto!)}. Renovalo y cargá la fecha nueva.` : `${textoRut(rut)}. Conviene empezar el trámite de renovación.`}</p>}
      {texto('irr', 'Número de irrigación (derecho de riego)', 'Ej.: código de cauce y padrón de Irrigación', 60)}
      <div className="three">{siNo('casa', '¿Tiene casa?')}{siNo('galpon', '¿Tiene galpón?')}{siNo('luz', '¿Tiene corriente eléctrica?')}</div>
      {!owner && <p className="muted small">{mensura ? 'Las hectáreas y el catastro los podés corregir vos; lo demás lo carga el Dueño.' : 'Estos datos los carga el Dueño.'}</p>}
    </div>
}

/** Lista de los cuadros con sus datos (año, superficie, hileras, marco, conducción…) para ver de un vistazo qué falta y completarlo. */
function DatosCuadros({ cultivos, cols, sel, onEditar, onHistorial }: { cultivos: { id: string; f: Cuadro }[]; cols: number; sel: string | null; onEditar(id: string): void; onHistorial(id: string): void }) {
  const lista = [...cultivos].sort((a, b) => nroCuadro(a.f, cols) - nroCuadro(b.f, cols)), faltan = (c: Cuadro) => faltanDatos(c)
  const completos = lista.filter((c) => !faltan(c.f).length).length
  // Abierta mientras falten datos (la lista llega después del primer render), salvo que la persona la cierre.
  const [open, setOpen] = useState<boolean | null>(null), abierta = open ?? completos < lista.length
  if (!lista.length) return null
  const coma = (n: number | null | undefined) => String(n ?? '').replace('.', ',')
  return <details className="datos-finca" open={abierta} onToggle={(e) => { const o = (e.target as HTMLDetailsElement).open; if (o !== abierta) setOpen(o) }}>
    <summary><strong>Datos de los cuadros</strong> <span className="muted small">{completos === lista.length ? 'Todos completos' : `${completos} de ${lista.length} completos`}</span></summary>
    <div className="dq-lista">{lista.map((c) => { const f = c.f, falta = faltan(f), dens = f.dens ?? plantasHa(f.dh, f.dp)
      const datos = [f.anio ? `Plantado en ${f.anio}` : '', f.ha ? `${coma(f.ha)} ha${f.han && f.han !== f.ha ? ` (${coma(f.han)} netas)` : ''}` : '', f.hil ? `${f.hil} hileras` : '', f.dh && f.dp ? `Marco ${coma(f.dh)} × ${coma(f.dp)} m` : f.dh ? `${coma(f.dh)} m entre hileras` : '', dens ? `${dens.toLocaleString('es-AR')} pl/ha` : '', f.cond ?? '', f.tplan ?? '', f.pie ? `Pie ${f.pie}` : ''].filter(Boolean)
      return <div key={c.id} className={`dq-fila ${sel === c.id ? 'on' : ''}`}><Fruit esp={f.esp} px={20} />
        <div className="dq-txt"><strong>{etiquetaCuadro(f, cols)} · {ESP[f.esp]?.n ?? 'Sin cultivo'}{f.var ? ` ${f.var}` : ''}</strong>
          <small className="muted">{datos.join(' · ')}</small>{falta.length > 0 && <small className="dq-falta">Falta: {falta.join(', ')}</small>}</div>
        <span className="dq-acc"><button type="button" className={`btn small ${falta.length ? 'primary' : ''}`} onClick={() => onEditar(c.id)} aria-label={`${falta.length ? 'Completar' : 'Editar'} ${etiquetaCuadro(f, cols)}`}>{falta.length ? 'Completar' : 'Editar'}</button>
        <button type="button" className="btn small ghost" onClick={() => onHistorial(c.id)} aria-label={`Historial de ${etiquetaCuadro(f, cols)}`}>Historial</button></span></div> })}</div>
  </details>
}

function OrganizarCuadros({ finca, mine }: { finca: { id: string; f: { cols: number; rows: number } }; mine: { id: string; f: Cuadro }[] }) {
  const { store } = useData(), [a, setA] = useState({ n: '5', esp: 'ciruela', ha: '1' }), [cols, setCols] = useState(String(finca.f.cols)), [err, setErr] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null)
  const n = Number(a.n), ha = Number(a.ha.replace(',', '.'))
  async function agregar() {
    setOk(null); const m = validarAlta(n, ha, mine.length); setErr(m); if (m) return
    const lugares = lugaresLibres(mine.map((c) => c.f), finca.f.cols, n)
    const filas = Math.max(finca.f.rows, filasNecesarias([...mine.map((c) => c.f), ...lugares]))
    await store.patchMany([...lugares.map((p) => ({ entity: 'cuadro', id: uuidv7(), fields: { finca_id: finca.id, i: p.i, j: p.j, ha, esp: a.esp, var: '', anio: YEAR, dens: null, estado: 'joven', nota: '' } as Record<string, unknown> })),
      ...(filas !== finca.f.rows ? [{ entity: 'finca', id: finca.id, fields: { rows: filas } }] : [])])
    setOk(`Listo: ${n} ${n === 1 ? 'cuadro' : 'cuadros'} de ${ESP[a.esp]?.n.toLowerCase()} agregados.`)
  }
  async function aplicarCols() {
    setOk(null); const c = Number(cols)
    if (!Number.isInteger(c) || c < 1 || c > MAX_COLS) return setErr(`Entre 1 y ${MAX_COLS} cuadros por fila.`)
    setErr(null); const ps = reacomodar(mine, c)
    await store.patchMany([...ps.map((p) => ({ entity: 'cuadro', id: p.id, fields: { i: p.i, j: p.j, ...(p.w ? { w: p.w } : {}) } })), { entity: 'finca', id: finca.id, fields: { cols: c, rows: Math.max(1, filasNecesarias(ps.map((p) => ({ ...mine.find((m) => m.id === p.id)!.f, ...p })))) } }])
    setOk('Cuadros reacomodados.')
  }
  return <details className="editor"><summary><strong>Organizar cuadros</strong> <span className="muted small">· agregar varios, cambiar la forma de la grilla</span></summary>
    <p className="muted small">No hace falta que todos los cuadros sean iguales: cada uno tiene sus hectáreas, su nombre y su lugar. Tocá un cuadro para editarlo, moverlo o quitarlo.</p>
    <div className="frow2"><Field label="Cantidad"><input inputMode="numeric" value={a.n} onChange={(e) => setA({ ...a, n: e.target.value })} /></Field>
      <Field label="Cultivo"><select value={a.esp} onChange={(e) => setA({ ...a, esp: e.target.value })}>{Object.keys(ESP).map((k) => <option key={k} value={k}>{ESP[k].n}</option>)}</select></Field>
      <Field label="Hectáreas de cada uno"><input inputMode="decimal" value={a.ha} onChange={(e) => setA({ ...a, ha: e.target.value })} /></Field></div>
    <button type="button" className="btn primary" onClick={() => void agregar()}>Añadir {Number.isInteger(n) && n > 0 ? n : ''} {n === 1 ? 'cuadro' : 'cuadros'} de {ESP[a.esp]?.n.toLowerCase()}</button>
    <p className="muted small">Se ubican primero en los huecos y después en filas nuevas abajo.</p>
    <div className="inline bottom"><Field label="Cuadros por fila"><input inputMode="numeric" value={cols} onChange={(e) => setCols(e.target.value)} /></Field><button type="button" className="btn" onClick={() => void aplicarCols()}>Reacomodar</button></div>
    {err && <p className="err" role="alert">{err}</p>}{ok && <p className="ok" role="status">{ok}</p>}</details>
}
