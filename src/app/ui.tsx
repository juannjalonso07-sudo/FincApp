import { useEffect, useState, type ReactNode } from 'react'
import { fruitSvg } from '../domain/fruit'
import { ESP } from '../domain/catalog'
import { anchoDe, etiquetaCuadro, largoDe, nroCuadro } from '../domain/cuadros'
import type { Cuadro, Moneda } from '../domain/types'

export const Fruit = ({ esp, px = 20 }: { esp: string; px?: number }) => <span className="fruit" dangerouslySetInnerHTML={{ __html: fruitSvg(esp, px) }} />
export function Field({ label, error, children }: { label: string; error?: string | null; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{error && <small className="err">{error}</small>}</label>
}
export function Steps({ labels, step }: { labels: string[]; step: number }) {
  return <ol className="steps" aria-label="Pasos">{labels.map((l, i) => <li key={l} className={i === step ? 'on' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}><b>{i + 1}</b>{l}</li>)}</ol>
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="muted empty">{children}</p>
export const Pill = ({ k, children }: { k: 'ok' | 'warn' | 'bad' | 'neutral'; children: ReactNode }) => <span className={`pill2 ${k}`}>{children}</span>

/** Elegir "toda la finca" o algunos cuadros tocándolos en la grilla. `sel` vacío = toda la finca. Los cuadros en carencia llevan un borde ámbar. */
export function CuadroPicker({ cuadros, cols, sel, onChange, enCarencia, titulo }: { cuadros: { id: string; f: Cuadro }[]; cols: number; sel: string[]; onChange(sel: string[]): void; enCarencia?: string[]; titulo: string }) {
  const toda = sel.length === 0
  const orden = [...cuadros].sort((a, b) => a.f.j - b.f.j || a.f.i - b.f.i)
  const [abierto, setAbierto] = useState(!toda)
  if (!cuadros.length) return null
  return <div className="cpick"><div className={`seg ${abierto ? 'r' : ''}`} role="group" aria-label={titulo}><i />
    <button type="button" aria-pressed={!abierto} onClick={() => { setAbierto(false); onChange([]) }}>Toda la finca</button>
    <button type="button" aria-pressed={abierto} onClick={() => setAbierto(true)}>Algunos cuadros</button></div>
    {abierto && <><p className="muted small">Tocá los cuadros. {sel.length ? `Elegiste ${sel.length} de ${cuadros.length}.` : 'Si no elegís ninguno, cuenta como toda la finca.'}{enCarencia?.length ? ' Los de borde ámbar siguen en carencia.' : ''}</p>
      <div className="grid" role="group" aria-label={titulo} style={{ gridTemplateColumns: `repeat(${cols}, minmax(48px, 1fr))` }}>
        {orden.map((c) => { const on = sel.includes(c.id), car = enCarencia?.includes(c.id)
          return <button type="button" key={c.id} className={`cell ${on ? 'on' : ''} ${car ? 'car' : ''} ${c.f.forma && c.f.forma !== 'rect' ? `forma-${c.f.forma}` : ''}`} aria-pressed={on}
            style={{ gridColumn: `${c.f.i + 1} / span ${Math.min(anchoDe(c.f), cols)}`, gridRow: `${c.f.j + 1} / span ${largoDe(c.f)}`, background: `color-mix(in srgb, ${(ESP[c.f.esp] ?? ESP.otro).c} ${on ? 55 : 22}%, var(--surface))` }}
            aria-label={`${etiquetaCuadro(c.f, cols)}, ${ESP[c.f.esp]?.n ?? 'sin cultivo'} ${c.f.var}${car ? ', en carencia' : ''}`}
            onClick={() => onChange(on ? sel.filter((x) => x !== c.id) : [...sel, c.id])}><CeldaCuadro c={c.f} cols={cols} /></button> })}</div>
      <div className="quick"><button type="button" className="btn small ghost" onClick={() => onChange(orden.map((c) => c.id))}>Elegir todos</button>{sel.length > 0 && <button type="button" className="btn small ghost" onClick={() => onChange([])}>Limpiar</button>}</div></>}
  </div>
}

/** Contenido de una celda de la grilla: número, fruta, nombre o variedad, y hectáreas. */
export function CeldaCuadro({ c, cols, fruta = 18 }: { c: Cuadro; cols: number; fruta?: number }) {
  return <><b className="nro">{nroCuadro(c, cols)}</b><Fruit esp={c.esp} px={fruta} /><small>{c.nom?.trim() || c.var || ESP[c.esp]?.n}</small><small className="ha">{Number(c.ha || 0).toLocaleString('es-AR')} ha</small></>
}

/** "cuadros 1, 4 y 7" (o sus nombres, si se los pusieron) a partir de los ids guardados. Los cuadros que ya no existen no se muestran. */
export function nombresCuadros(ids: string[], cuadros: { id: string; f: Cuadro }[], cols: number): string {
  const qs = ids.map((id) => cuadros.find((c) => c.id === id)).filter(Boolean).map((c) => c!.f).sort((a, b) => nroCuadro(a, cols) - nroCuadro(b, cols))
  if (!qs.length) return 'cuadros ya quitados'
  const y = (l: string[]) => (l.length === 1 ? l[0] : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`)
  if (qs.some((c) => c.nom?.trim())) return y(qs.map((c) => etiquetaCuadro(c, cols)))
  const n = qs.map((c) => String(nroCuadro(c, cols)))
  return n.length === 1 ? `cuadro ${n[0]}` : `cuadros ${y(n)}`
}

const numPlata = (s: string) => { const n = Number(s.trim().replace(/\$|\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return s.trim() && Number.isFinite(n) ? n : null }
/** Precio con su moneda; se guarda al salir del campo. Sin `monedas`, no muestra el selector y guarda siempre en pesos. */
export function PrecioEnLinea({ valor, moneda, unidad, onSave, monedas = true, label = 'Precio' }: { valor?: number | null; moneda?: Moneda; unidad: string; onSave(pr: number | null, m: Moneda): void; monedas?: boolean; label?: string }) {
  const [t, setT] = useState(valor ? String(valor).replace('.', ',') : ''), [m, setM] = useState<Moneda>(moneda ?? 'ARS'), [err, setErr] = useState(false)
  useEffect(() => { setT(valor ? String(valor).replace('.', ',') : ''); setM(moneda ?? 'ARS') }, [valor, moneda])
  const guardar = (mm = m) => { const n = numPlata(t); if (t.trim() && !(n != null && n > 0)) return setErr(true); setErr(false); if ((n ?? null) !== (valor ?? null) || mm !== (moneda ?? 'ARS')) onSave(n, mm) }
  return <span className="precio-in">{monedas ? <select aria-label="Moneda" value={m} onChange={(e) => { const mm = e.target.value as Moneda; setM(mm); guardar(mm) }}><option value="ARS">$</option><option value="USD">US$</option></select> : <span aria-hidden="true">$</span>}
    <input inputMode="decimal" aria-label={label} value={t} aria-invalid={err} placeholder="sin precio" onChange={(e) => setT(e.target.value)} onBlur={() => guardar()} /><small className="muted">/{unidad}</small></span>
}
