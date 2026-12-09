import { useEffect, useRef, useState } from 'react'
import { useData } from '../DataProvider'
import type { Row } from '../../domain/carencia'
import type { Cuadro } from '../../domain/types'
import { numero } from '../../domain/aplicacion'
import { etiquetaCuadro } from '../../domain/cuadros'
import { METODOS, m3HoraHa, resumenSistema, sistemaDe, validarSistema, type MetodoRiego, type RiegoCfg, type SistemaRiego } from '../../domain/riego'
import { derivedId } from '../../lib/ids'
import { Field } from '../ui'

type Txt = Record<'caudal' | 'gpp' | 'gpm' | 'qg' | 'epp' | 'ax' | 'ay', string>
const aTxt = (s: SistemaRiego | null): Txt => { const t = (n?: number | null) => (n == null ? '' : String(n).replace('.', ',')); return { caudal: t(s?.caudal), gpp: t(s?.gpp), gpm: t(s?.gpm), qg: t(s?.qg), epp: t(s?.epp), ax: t(s?.ax), ay: t(s?.ay) } }
/** Arma el sistema con solo los datos de su método (el resto en null, así no queda un dato viejo de otro método). */
function deTxt(met: MetodoRiego, t: Txt, porMetro: boolean): SistemaRiego {
  const n = (k: keyof Txt) => numero(t[k]) ?? null
  return { met, caudal: met === 'surco' ? n('caudal') : null, qg: met === 'surco' ? null : n('qg'), gpp: met === 'goteo' && !porMetro ? n('gpp') : null, gpm: met === 'goteo' && porMetro ? n('gpm') : null,
    epp: met === 'micro' ? n('epp') : null, ax: met === 'aspersion' ? n('ax') : null, ay: met === 'aspersion' ? n('ay') : null }
}

/** Formulario de un sistema de riego (el de la finca o el de un cuadro que riega distinto). `ejemplo`: un cuadro para mostrar cuánta agua da por hora. */
function SistemaForm({ inicial, ejemplo, nomEjemplo = '', onSave, onCancel, guardar = 'Guardar' }: { inicial: SistemaRiego | null; ejemplo?: Row<Cuadro>; nomEjemplo?: string; onSave(s: SistemaRiego): Promise<void> | void; onCancel?(): void; guardar?: string }) {
  const [met, setMet] = useState<MetodoRiego | undefined>(inicial?.met), [t, setT] = useState<Txt>(aTxt(inicial)), [porMetro, setPorMetro] = useState(!!inicial?.gpm), [err, setErr] = useState<string | null>(null)
  const set = (k: keyof Txt) => (e: { target: { value: string } }) => setT({ ...t, [k]: e.target.value })
  const s = met ? deTxt(met, t, porMetro) : null, v = s ? validarSistema(s) : null
  const porHora = s && !v && ejemplo ? (s.met === 'surco' ? null : m3HoraHa(s, ejemplo.f)) : null
  async function ok() { if (!s) return setErr('Elegí cómo se riega.'); if (v) return setErr(v); setErr(null); await onSave(s) }
  return <div className="sistema">
    <div className="chips" role="group" aria-label="Cómo se riega">{(Object.keys(METODOS) as MetodoRiego[]).map((m) => <button type="button" key={m} className={`chip ${met === m ? 'on' : ''}`} aria-pressed={met === m} onClick={() => setMet(m)} title={METODOS[m].s}>{METODOS[m].n}</button>)}</div>
    {met && <p className="muted small">{METODOS[met].s}.</p>}
    {met === 'goteo' && <>
      <div className={`seg ${porMetro ? 'r' : ''}`} role="group" aria-label="Cómo se cuentan los goteros"><i /><button type="button" aria-pressed={!porMetro} onClick={() => setPorMetro(false)}>Goteros por planta</button><button type="button" aria-pressed={porMetro} onClick={() => setPorMetro(true)}>Goteros por metro</button></div>
      <div className="two">{porMetro ? <Field label="Goteros por metro de hilera"><input inputMode="decimal" value={t.gpm} onChange={set('gpm')} placeholder="Ej.: 1 (uno cada metro)" /></Field>
        : <Field label="Goteros por planta"><input inputMode="decimal" value={t.gpp} onChange={set('gpp')} placeholder="Ej.: 2" /></Field>}
        <Field label="Litros por hora de cada gotero"><input inputMode="decimal" value={t.qg} onChange={set('qg')} placeholder="Ej.: 4 (viene en la manguera o la bolsa)" /></Field></div>
      <p className="muted small">{porMetro ? 'Los metros de hilera por hectárea salen de la distancia entre hileras del cuadro.' : 'Las plantas por hectárea salen del marco de cada cuadro.'}</p></>}
    {met === 'micro' && <div className="two"><Field label="Microaspersores por planta"><input inputMode="decimal" value={t.epp} onChange={set('epp')} placeholder="Ej.: 1, o 0,5 si hay uno cada dos plantas" /></Field>
      <Field label="Litros por hora de cada uno"><input inputMode="decimal" value={t.qg} onChange={set('qg')} placeholder="Ej.: 40" /></Field></div>}
    {met === 'aspersion' && <div className="two"><Field label="Metros entre aspersores"><input inputMode="decimal" value={t.ax} onChange={set('ax')} placeholder="Ej.: 12" /></Field><Field label="Metros entre líneas"><input inputMode="decimal" value={t.ay} onChange={set('ay')} placeholder="Ej.: 12" /></Field>
      <Field label="Litros por hora de cada aspersor"><input inputMode="decimal" value={t.qg} onChange={set('qg')} placeholder="Ej.: 1200" /></Field></div>}
    {met === 'surco' && <><Field label="Caudal que entra durante el riego (litros por segundo)"><input inputMode="decimal" value={t.caudal} onChange={set('caudal')} placeholder="Ej.: 30" /></Field>
      <p className="muted small">Es el caudal de la hijuela en tu turno (te lo dice el tomero o la inspección de cauce) o el de la bomba del pozo. Se reparte entre los cuadros que riegues según sus hectáreas.</p></>}
    {porHora != null && ejemplo && <p className="note ok small">En {nomEjemplo || 'el cuadro'} esto da {(Math.round(porHora * 10) / 10).toLocaleString('es-AR')} m³ por hora y por hectárea ({(Math.round(porHora * 10) / 100).toLocaleString('es-AR')} mm por hora).</p>}
    {err && <p className="err" role="alert">{err}</p>}
    <div className="quick"><button type="button" className="btn primary small" onClick={() => void ok()}>{guardar}</button>{onCancel && <button type="button" className="btn ghost small" onClick={onCancel}>Cancelar</button>}</div>
  </div>
}

/** Cómo se riega una finca: se configura una vez (el sistema de toda la finca y los cuadros que riegan distinto). Después alcanza con cargar las horas. */
export function RiegoConfig({ fincaId, fincaNombre, cfg, cuadros, cols, abierta }: { fincaId: string; fincaNombre: string; cfg: RiegoCfg | undefined; cuadros: Row<Cuadro>[]; cols: number; abierta: boolean }) {
  const { store } = useData(), id = derivedId(fincaId, 'riegocfg')
  const [open, setOpen] = useState(abierta), [editFinca, setEditFinca] = useState(false), [editCu, setEditCu] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null)
  const recienGuardada = useRef(false)
  useEffect(() => { setEditFinca(false); setEditCu(null); setOk(null) }, [fincaId])
  // Abierta mientras falte configurar (los datos pueden llegar después del primer render). Al guardar queda abierta, con el aviso de listo.
  useEffect(() => { if (abierta || !recienGuardada.current) setOpen(abierta); recienGuardada.current = false }, [fincaId, abierta])
  const general = cfg ? (cfg.met ? cfg : sistemaDe({ ...cfg, por: undefined }, '')) : null, por = cfg?.por ?? {}
  const distintos = cuadros.filter((c) => por[c.id]?.met), conDatos = cuadros.find((c) => c.f.dens && c.f.dh) ?? cuadros[0]
  // Solo se mandan los campos que cambian: riegocfg también guarda el costo del agua (pantalla Costos).
  async function guardarFinca(s: SistemaRiego) { recienGuardada.current = true; await store.patch('riegocfg', id, { finca_id: fincaId, ...s }); setEditFinca(false); setOk('Listo: desde ahora la app calcula el agua con las horas.') }
  async function guardarCuadro(cuId: string, s: SistemaRiego | null) {
    const n = { ...por }; if (s) n[cuId] = s; else delete n[cuId]
    await store.patch('riegocfg', id, { finca_id: fincaId, por: n }); setEditCu(null); setOk(null)
  }
  const nom = (c: Row<Cuadro>) => etiquetaCuadro(c.f, cols)
  const sinGeneral = !general?.met
  return <details className="card riegocfg" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
    <summary><span>Cómo se riega {fincaNombre}</span> <span className="muted small">{resumenSistema(general)}{distintos.length ? ` · ${distintos.length} cuadro${distintos.length > 1 ? 's' : ''} distinto${distintos.length > 1 ? 's' : ''}` : ''}</span></summary>
    <p className="muted small">Se carga una sola vez. Con esto la app calcula los m³, los mm y los m³ por hectárea a partir de las horas de riego, sin medir nada.</p>
    {sinGeneral || editFinca ? <SistemaForm key={fincaId} inicial={general} ejemplo={conDatos} nomEjemplo={conDatos ? nom(conDatos) : ''} onSave={guardarFinca} onCancel={sinGeneral ? undefined : () => setEditFinca(false)} guardar={sinGeneral ? 'Guardar cómo se riega' : 'Guardar cambios'} />
      : <div className="between"><span><strong>Toda la finca:</strong> {resumenSistema(general)}</span><button className="link" onClick={() => { setEditFinca(true); setOk(null) }}>Cambiar</button></div>}
    {ok && <p className="ok" role="status">{ok}</p>}
    {cuadros.length > 1 && !sinGeneral && <>
      <h3>Cuadros que riegan distinto</h3>
      <p className="muted small">Por ejemplo, un cuadro nuevo con goteo en una finca que se riega por surco.</p>
      {distintos.length > 0 && <ul className="plain">{distintos.map((c) => <li key={c.id} className="between"><span><strong>{nom(c)}</strong> · {resumenSistema(por[c.id])}</span><span className="acciones"><button className="link" onClick={() => setEditCu(c.id)}>Cambiar</button><button className="link bad" onClick={() => void guardarCuadro(c.id, null)}>Como la finca</button></span></li>)}</ul>}
      {editCu ? <div className="sub"><Field label="Cuadro"><select value={editCu} onChange={(e) => setEditCu(e.target.value)}>{cuadros.map((c) => <option key={c.id} value={c.id}>{nom(c)}{c.f.var ? ` · ${c.f.var}` : ''}</option>)}</select></Field>
        <SistemaForm key={editCu} inicial={por[editCu] ?? null} ejemplo={cuadros.find((c) => c.id === editCu)} nomEjemplo={(() => { const c = cuadros.find((x) => x.id === editCu); return c ? nom(c) : '' })()} onSave={(s) => guardarCuadro(editCu, s)} onCancel={() => setEditCu(null)} guardar="Guardar este cuadro" /></div>
        : <button className="btn small ghost" onClick={() => setEditCu(cuadros.find((c) => !por[c.id]?.met)?.id ?? cuadros[0].id)}>+ Un cuadro riega distinto</button>}</>}
  </details>
}
