import { fmtDate } from '../domain/dates'
import { cantTexto, loteTexto, vencido, type StockInsumo, type UnidadStock } from '../domain/stock'
import type { LoteUsado } from '../domain/types'

/** En cada ítem de la cura o la fertilización: el lote que se tomó solo del galpón. Solo se puede cambiar si hay más de uno con saldo. */
export function LoteItem({ s, lote, fecha, onChange }: { s?: StockInsumo; lote?: LoteUsado; fecha: string; onChange(l: LoteUsado | undefined): void }) {
  if (!s) return lote ? <span className="muted small">{loteTexto(lote, fmtDate)}</span> : null
  const opciones = s.lotes.filter((l) => (l.saldo > 0 && l.fecha <= fecha) || l.m === lote?.m)
  const venc = lote && vencido(lote.vto, fecha)
  return <span className="lote-item small">
    {opciones.length > 1
      ? <label className="muted">Lote <select aria-label="Lote del envase" value={lote?.m ?? ''} onChange={(e) => { const l = opciones.find((x) => x.m === e.target.value); onChange(l ? { m: l.m, l: l.l, ...(l.vto ? { vto: l.vto } : {}) } : undefined) }}>
          {!lote && <option value="">—</option>}
          {opciones.map((l) => <option key={l.m} value={l.m}>{l.l}{l.vto ? ` · vence ${fmtDate(l.vto)}` : ''} · quedan {cantTexto(l.saldo, s.u)}</option>)}</select></label>
      : lote ? <span className="muted">{loteTexto(lote, fmtDate)}</span>
      : <span className="muted">No queda stock cargado de este producto.</span>}
    {venc && <span className="note warn">Este lote venció el {fmtDate(lote!.vto!)}.</span>}
  </span>
}

/** En la confirmación: si con esta aplicación algún insumo queda en negativo en el galpón (falta cargar una compra). Se avisa, no se exige. */
export function AvisoSaldo({ saldos, nombre }: { saldos: { p: string; saldo: number; u: UnidadStock }[]; nombre(p: string): string }) {
  const neg = saldos.filter((x) => x.saldo < 0)
  if (!neg.length) return null
  return <p className="note warn">En el galpón no alcanza: {neg.map((x) => `${nombre(x.p)} quedaría en ${cantTexto(x.saldo, x.u)}`).join(', ')}. ¿Falta cargar una compra en Stock? Podés guardar igual.</p>
}
