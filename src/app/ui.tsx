import { useState, type ReactNode } from 'react'
import { fruitSvg } from '../domain/fruit'
import { ESP } from '../domain/catalog'
import { nroCuadro } from '../domain/carencia'
import type { Cuadro } from '../domain/types'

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
        {orden.map((c) => { const on = sel.includes(c.id), n = nroCuadro(c.f, cols), car = enCarencia?.includes(c.id)
          return <button type="button" key={c.id} className={`cell ${on ? 'on' : ''} ${car ? 'car' : ''}`} aria-pressed={on}
            style={{ background: `color-mix(in srgb, ${(ESP[c.f.esp] ?? ESP.otro).c} ${on ? 55 : 22}%, var(--surface))` }}
            aria-label={`Cuadro ${n}, ${ESP[c.f.esp]?.n ?? 'sin cultivo'} ${c.f.var}${car ? ', en carencia' : ''}`}
            onClick={() => onChange(on ? sel.filter((x) => x !== c.id) : [...sel, c.id])}><b className="nro">{n}</b><Fruit esp={c.f.esp} px={18} /><small>{c.f.var || ESP[c.f.esp]?.n}</small></button> })}</div>
      <div className="quick"><button type="button" className="btn small ghost" onClick={() => onChange(orden.map((c) => c.id))}>Elegir todos</button>{sel.length > 0 && <button type="button" className="btn small ghost" onClick={() => onChange([])}>Limpiar</button>}</div></>}
  </div>
}

/** "cuadros 1, 4 y 7" a partir de los ids guardados. Los cuadros que ya no existen no se muestran. */
export function nombresCuadros(ids: string[], cuadros: { id: string; f: Cuadro }[], cols: number): string {
  const n = ids.map((id) => cuadros.find((c) => c.id === id)).filter(Boolean).map((c) => nroCuadro(c!.f, cols)).sort((a, b) => a - b)
  if (!n.length) return 'cuadros ya quitados'
  if (n.length === 1) return `cuadro ${n[0]}`
  return `cuadros ${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`
}
