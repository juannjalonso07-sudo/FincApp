import { useRef, useState } from 'react'
import { useData } from './DataProvider'
import { validarProducto } from '../domain/carencia'
import type { Producto } from '../domain/types'
import { achicarFoto, fotoValida } from '../lib/foto'
import { uuidv7 } from '../lib/ids'
import { Field } from './ui'

/** Imagen predeterminada de un producto sin foto: un bidón con una hoja, con los colores del tema. */
function BidonPredeterminado({ px }: { px: number }) {
  return <svg viewBox="0 0 64 64" width={px} height={px} aria-hidden="true" className="prod-def">
    <rect width="64" height="64" rx="12" fill="var(--surface2)" />
    <path d="M25 10h10v6H25z" fill="var(--line-strong)" />
    <path d="M22 16h20a4 4 0 0 1 4 4v4l4 4v22a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V24a8 8 0 0 1 8-8z" fill="var(--primary)" />
    <path d="M38 16h4a4 4 0 0 1 4 4v4h-6a2 2 0 0 1-2-2z" fill="var(--surface2)" opacity=".35" />
    <rect x="19" y="30" width="26" height="18" rx="3" fill="var(--surface)" />
    <path d="M32 45c-5 0-7-4-7-7 4 0 7 2 7 7zm0 0c0-6 3-9 8-9 0 4-3 9-8 9z" fill="var(--accent)" />
  </svg>
}

/** Imagen predeterminada de un fertilizante sin foto: una bolsa con una hoja. */
function BolsaPredeterminada({ px }: { px: number }) {
  return <svg viewBox="0 0 64 64" width={px} height={px} aria-hidden="true" className="prod-def">
    <rect width="64" height="64" rx="12" fill="var(--surface2)" />
    <path d="M18 12h28l-2 5 4 33a4 4 0 0 1-4 4.5H20a4 4 0 0 1-4-4.5l4-33z" fill="var(--primary)" />
    <path d="M18 12h28l-2 5H20z" fill="var(--line-strong)" />
    <rect x="21" y="27" width="22" height="19" rx="3" fill="var(--surface)" />
    <path d="M32 43c-5 0-7-4-7-7 4 0 7 2 7 7zm0 0c0-6 3-9 8-9 0 4-3 9-8 9z" fill="var(--accent)" />
  </svg>
}

/** Foto del producto, o la imagen predeterminada si no tiene (o si la guardada no es válida). `def`: bidón (fitosanitario) o bolsa (fertilizante). */
export function ProductoFoto({ p, px = 44, def = 'bidon' }: { p?: Pick<Producto, 'n' | 'foto'> | null; px?: number; def?: 'bidon' | 'bolsa' }) {
  return fotoValida(p?.foto)
    ? <img className="prod-foto" src={p!.foto} alt={`Foto de ${p!.n}`} width={px} height={px} style={{ width: px, height: px }} />
    : <span className="prod-foto" style={{ width: px, height: px }}>{def === 'bolsa' ? <BolsaPredeterminada px={px} /> : <BidonPredeterminado px={px} />}</span>
}

/** Elegir foto: sacarla con la cámara o traerla de la galería. En la app de Android, Capacitor abre la cámara o el selector del sistema. */
export function ElegirFoto({ foto, nombre, onChange, def }: { foto?: string; nombre: string; onChange(f: string | undefined): void; def?: 'bidon' | 'bolsa' }) {
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null)
  async function tomar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setBusy(true); setErr(null)
    try { onChange(await achicarFoto(file)) } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  return <div className="prod-elegir">
    <ProductoFoto p={{ n: nombre || 'el producto', foto }} px={88} def={def} />
    <div>
      <div className="quick">
        <button type="button" className={`btn small ${busy ? 'busy' : ''}`} disabled={busy} onClick={() => cam.current?.click()}>Sacar foto</button>
        <button type="button" className="btn small" disabled={busy} onClick={() => gal.current?.click()}>Elegir de la galería</button>
        {foto && <button type="button" className="btn small ghost" onClick={() => onChange(undefined)}>Quitar foto</button>}
      </div>
      <p className="muted small">{foto ? 'Así se va a ver en la lista.' : 'Opcional. Si no cargás foto, usamos esta imagen.'}</p>
      {err && <p className="err" role="alert">{err}</p>}
    </div>
    <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void tomar(e)} />
    <input ref={gal} type="file" accept="image/*" hidden onChange={(e) => void tomar(e)} />
  </div>
}

const VACIO = { n: '', t: '', plaga: '', senasa: '', c: '', e: '', d: '', u: 'L/ha', foto: undefined as string | undefined }
const formDe = (p: Producto) => ({ n: p.n, t: p.t ?? '', plaga: p.plaga ?? '', senasa: p.senasa ?? '', c: String(p.c ?? ''), e: String(p.e ?? ''), d: String(p.d ?? '').replace('.', ','), u: p.u, foto: p.foto })

/** Formulario para cargar un producto propio, o corregirlo (`editar`). Se guarda primero en el equipo (anda sin señal) y se sincroniza después.
 *  Al corregir no se toca el precio, y las curas ya guardadas no cambian (guardan su copia de la carencia). */
export function ProductoForm({ onSaved, onCancel, boton = 'Agregar', editar }: { onSaved?(id: string, p: Producto): void; onCancel?(): void; boton?: string; editar?: { id: string; p: Producto } }) {
  const { store } = useData(), [f, setF] = useState(editar ? formDe(editar.p) : VACIO), [err, setErr] = useState<string | null>(null), saving = useRef(false)
  async function add() {
    if (saving.current) return
    const p: Partial<Producto> = { n: f.n.trim(), t: f.t.trim(), c: f.c === '' ? undefined : Number(f.c), e: f.e === '' ? undefined : Number(f.e), d: Number(f.d.replace(',', '.')), u: f.u, ...(editar ? {} : { pr: null }),
      ...(f.plaga.trim() ? { plaga: f.plaga.trim() } : {}), ...(f.senasa.trim() ? { senasa: f.senasa.trim().replace(/\s+/g, ' ') } : {}), ...(f.foto ? { foto: f.foto } : {}) }
    const m = validarProducto(p); if (m) return setErr(m)
    // Al corregir, lo que se borró se manda vacío (un patch no puede sacar un campo).
    const guardar = editar ? { plaga: '', senasa: '', foto: '', ...p } : p
    setErr(null); saving.current = true
    try { const id = editar?.id ?? uuidv7(); await store.patch('producto', id, guardar as Record<string, unknown>); if (!editar) setF(VACIO); onSaved?.(id, p as Producto) } finally { saving.current = false }
  }
  return <div className="prod-form">
    <ElegirFoto foto={f.foto} nombre={f.n} onChange={(foto) => setF({ ...f, foto })} />
    <div className="two"><Field label="Nombre del producto"><input value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} maxLength={80} /></Field>
      <Field label="Tipo o principio activo"><input value={f.t} onChange={(e) => setF({ ...f, t: e.target.value })} placeholder="Fungicida, Spinosad…" maxLength={80} /></Field>
      <Field label="Para qué plaga o enfermedad"><input value={f.plaga} onChange={(e) => setF({ ...f, plaga: e.target.value })} placeholder="Carpocapsa, oídio…" maxLength={80} /></Field>
      <Field label="N° de inscripción SENASA (opcional)"><input value={f.senasa} onChange={(e) => setF({ ...f, senasa: e.target.value })} placeholder="Está en la etiqueta. Ej.: 33.456" maxLength={30} /></Field>
      <Field label="Dosis habitual por ha"><input inputMode="decimal" value={f.d} onChange={(e) => setF({ ...f, d: e.target.value })} /></Field>
      <Field label="Unidad"><select value={f.u} onChange={(e) => setF({ ...f, u: e.target.value })}><option>L/ha</option><option>kg/ha</option><option>cc/hl</option><option>g/hl</option></select></Field>
      <Field label="Carencia mercado interno (días)"><input inputMode="numeric" value={f.c} onChange={(e) => setF({ ...f, c: e.target.value })} /></Field>
      <Field label="Carencia exportación (días)"><input inputMode="numeric" value={f.e} onChange={(e) => setF({ ...f, e: e.target.value })} /></Field></div>
    <p className="muted small">Los días de carencia y el número de SENASA salen de la etiqueta del producto. El número lo pide la auditoría (GlobalG.A.P.).</p>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="quick"><button className="btn small primary" onClick={() => void add()}>{boton}</button>{onCancel && <button className="btn small ghost" onClick={onCancel}>Cancelar</button>}</div>
  </div>
}
