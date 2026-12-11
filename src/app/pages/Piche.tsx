import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useAuth } from '../AuthProvider'
import { supabase } from '../../supabase/client'
import { go, href, useRoute } from '../router'
import { PLANES_ABIERTOS, PLAN_INFO } from '../../plans/plans'
import { Icon } from '../../ui/icons'
import { MARGEN, leerPos, soltarBoton, topDe, type PosBoton } from '../pichePos'

export interface Msg { role: 'user' | 'assistant'; content: string }
const MAX_HIST = 39            // la Edge Function acepta hasta 40 y siempre impar (empieza y termina con el usuario)
const IDEAS = [
  '¿Qué puedo usar para carpocapsa en pera para exportación?',
  '¿Cuándo curé por última vez y cuándo termina la carencia?',
  '¿Cuántos bines llevo cosechados esta temporada?',
  '¿Cómo protejo los frutales de una helada tardía?',
]
const clave = (org: string) => `fincapp.piche.${org}`
const leerChat = (org: string): Msg[] => { try { const m = JSON.parse(localStorage.getItem(clave(org)) || '[]'); return Array.isArray(m) ? m : [] } catch { return [] } }

/** Lo que se manda: las últimas preguntas y respuestas, empezando siempre por una pregunta. */
export function recortar(m: Msg[]): Msg[] { const r = m.slice(-MAX_HIST); return r[0]?.role === 'assistant' ? r.slice(1) : r }

/** Markdown mínimo y seguro (sin HTML): párrafos, listas con "- " o "1. ", **negrita**, *cursiva* y títulos "#". */
export function Texto({ t }: { t: string }) {
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).map((p, i) => p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : p.length > 2 && p.startsWith('*') && p.endsWith('*') ? <em key={i}>{p.slice(1, -1)}</em> : <Fragment key={i}>{p}</Fragment>)
  const out: ReactNode[] = []; let lista: { ord: boolean; items: string[] } | null = null
  const cerrar = () => { if (lista) { const L = lista.ord ? 'ol' : 'ul'; out.push(<L key={out.length}>{lista.items.map((x, i) => <li key={i}>{inline(x)}</li>)}</L>); lista = null } }
  for (const linea of t.split('\n')) {
    const l = linea.trim(), ul = /^[-*•]\s+(.*)/.exec(l), ol = /^\d+[.)]\s+(.*)/.exec(l)
    if (ul || ol) { const ord = !!ol; if (!lista || lista.ord !== ord) { cerrar(); lista = { ord, items: [] } } lista.items.push((ul ?? ol)![1]); continue }
    cerrar()
    if (!l) continue
    const h = /^#{1,4}\s+(.*)/.exec(l)
    out.push(h ? <p key={out.length}><strong>{inline(h[1])}</strong></p> : <p key={out.length}>{inline(l.replace(/^>\s?/, ''))}</p>)
  }
  cerrar()
  return <>{out}</>
}

/** Botón flotante de Piche: está en todas las pantallas y abre el chat en un panel al costado (en el celular, a pantalla completa).
 *  El panel queda montado después de abrirlo, así una respuesta que llega con el panel cerrado no se pierde. */
const CLAVE_POS = 'fincapp.piche.pos'
const enCelular = () => matchMedia('(max-width: 720px)').matches
/** Espacio que se deja abajo: en el celular, la barra de pestañas. */
const abajoLibre = () => enCelular() ? 84 : 16

export function PicheFlotante() {
  const route = useRoute(), [abierto, setAbierto] = useState(false), [usado, setUsado] = useState(false), [nueva, setNueva] = useState(false)
  const [pos, setPos] = useState<PosBoton | null>(() => leerPos(localStorage.getItem(CLAVE_POS)))
  const [arrastre, setArrastre] = useState<{ left: number; top: number } | null>(null), [, setTam] = useState(0)
  const drag = useRef<{ dx: number; dy: number; x0: number; y0: number; movio: boolean } | null>(null), recienMovido = useRef(false)
  const abrir = () => { setAbierto(true); setUsado(true); setNueva(false) }
  // Enlaces viejos a #/piche: abren el panel sobre Inicio.
  useEffect(() => { if (route.page === 'piche') { abrir(); go('inicio') } }, [route.page])
  useEffect(() => {
    if (!abierto) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc)
  }, [abierto])
  useEffect(() => { const f = () => setTam(innerWidth * 10000 + innerHeight); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])

  // Mantener apretado y arrastrar mueve el botón; un toque sin moverlo abre el chat.
  const bajar = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, movio: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const mover = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current; if (!d) return
    if (!d.movio && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8) return
    d.movio = true
    const r = e.currentTarget.getBoundingClientRect()
    setArrastre({ left: Math.min(Math.max(e.clientX - d.dx, 0), innerWidth - r.width), top: Math.min(Math.max(e.clientY - d.dy, 0), innerHeight - r.height) })
  }
  const soltar = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current; drag.current = null
    if (!d?.movio) return
    const r = e.currentTarget.getBoundingClientRect()
    const p = soltarBoton(r.left + r.width / 2, r.top + r.height / 2, innerWidth, innerHeight, r.height, abajoLibre())
    setPos(p); setArrastre(null); localStorage.setItem(CLAVE_POS, JSON.stringify(p)); recienMovido.current = true
  }
  const estilo: React.CSSProperties | undefined = arrastre ? { left: arrastre.left, top: arrastre.top, right: 'auto', bottom: 'auto' }
    : pos ? { top: topDe(pos, innerHeight, 56, abajoLibre()), bottom: 'auto', ...(pos.lado === 'izq' ? { left: MARGEN, right: 'auto' } : { right: MARGEN, left: 'auto' }) } : undefined

  return <>
    {!abierto && <button className={`piche-fab ${arrastre ? 'moviendo' : ''} ${pos?.lado === 'izq' ? 'izq' : ''}`} style={estilo}
      onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={() => { drag.current = null; setArrastre(null) }}
      onClick={() => { if (recienMovido.current) { recienMovido.current = false; return } abrir() }}
      aria-label="Abrir Piche, tu asistente del campo" title="Tocá para preguntarle a Piche. Mantenelo apretado y arrastralo para moverlo.">
      <Icon n="piche" size={28} /><span>Piche</span>{nueva && <i className="piche-punto" aria-label="Respuesta nueva" />}</button>}
    {usado && <aside className={`piche-panel ${abierto ? 'abierto' : ''}`} role="dialog" aria-modal="false" aria-label="Piche, tu asistente del campo" hidden={!abierto}>
      <PicheChat abierto={abierto} onCerrar={() => setAbierto(false)} onRespuesta={() => { if (!abierto) setNueva(true) }} />
    </aside>}
  </>
}

function PicheChat({ abierto, onCerrar, onRespuesta }: { abierto: boolean; onCerrar: () => void; onRespuesta: () => void }) {
  const a = useAuth(), org = a.org!
  const [chat, setChat] = useState<Msg[]>(() => leerChat(org.id)), [txt, setTxt] = useState(''), [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null), [uso, setUso] = useState<{ usadas: number; tope: number } | null>(null), [online, setOnline] = useState(navigator.onLine)
  const fin = useRef<HTMLDivElement>(null), campo = useRef<HTMLTextAreaElement>(null)
  const nube = a.mode === 'cloud' && !!supabase

  useEffect(() => { setChat(leerChat(org.id)); setErr(null) }, [org.id])
  useEffect(() => { localStorage.setItem(clave(org.id), JSON.stringify(chat.slice(-60))) }, [chat, org.id])
  useEffect(() => { if (abierto) fin.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [chat.length, busy, abierto])
  useEffect(() => { if (abierto && matchMedia('(min-width: 721px)').matches) campo.current?.focus() }, [abierto])
  useEffect(() => { const on = () => setOnline(true), off = () => setOnline(false); addEventListener('online', on); addEventListener('offline', off); return () => { removeEventListener('online', on); removeEventListener('offline', off) } }, [])
  useEffect(() => {
    if (!nube || !online || !abierto) return
    void supabase!.rpc('piche_estado', { p_org: org.id }).then(({ data }) => { if (data) setUso({ usadas: data.usadas, tope: data.limite }) })
  }, [nube, online, org.id, abierto])

  const quedan = uso ? Math.max(0, uso.tope - uso.usadas) : null
  const sinConsultas = quedan === 0

  async function enviar(pregunta: string) {
    const q = pregunta.trim(); if (!q || busy) return
    if (q.length > 4000) return setErr('La pregunta es muy larga. Probá resumirla.')
    const nuevo: Msg[] = [...chat, { role: 'user', content: q }]
    setChat(nuevo); setTxt(''); setErr(null); setBusy(true)
    try {
      const { data, error } = await supabase!.functions.invoke('piche', { body: { org_id: org.id, mensajes: recortar(nuevo) } })
      if (error) {
        let m = 'No se pudo hablar con Piche. ¿Tenés conexión?', body: any = null
        try { body = await (error as any).context?.json(); m = body?.error ?? m } catch { /* ok */ }
        if (body?.limite) setUso({ usadas: body.usadas, tope: body.tope })
        throw new Error(m)
      }
      setChat([...nuevo, { role: 'assistant', content: data.respuesta }]); setUso({ usadas: data.usadas, tope: data.tope }); onRespuesta()
    } catch (e: any) { setChat(chat); setTxt(q); setErr(e.message) } finally { setBusy(false) }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void enviar(txt) }

  return <>
    <header className="piche-cab">
      <span className="piche-avatar" aria-hidden="true"><Icon n="piche" size={24} /></span>
      <div className="piche-titulo"><strong>Piche</strong><small>{busy ? 'Pensando…' : 'Tu asistente del campo'}</small></div>
      {chat.length > 0 && !busy && <button className="btn small ghost" onClick={() => { setChat([]); setErr(null) }}>Nueva</button>}
      <button className="btn small icon ghost" onClick={onCerrar} aria-label="Cerrar Piche"><Icon n="cerrar" /></button>
    </header>

    {!nube ? <div className="piche-cuerpo"><p className="muted">Piche necesita la nube: iniciá sesión con tu cuenta para usarlo.</p></div> : <>
      <div className="piche-cuerpo chat" aria-live="polite">
        {chat.length === 0 && <div className="chat-vacio"><p><strong>¡Hola! Soy Piche.</strong> Preguntame sobre plagas, curaciones, riego, cosecha, mercados o cómo usar FincApp. También puedo mirar lo que cargaste en la app.</p>
          <div className="chips">{IDEAS.map((i) => <button key={i} className="chip" disabled={!online || busy || sinConsultas} onClick={() => void enviar(i)}>{i}</button>)}</div></div>}
        {chat.map((m, i) => <div key={i} className={`burbuja ${m.role === 'user' ? 'yo' : 'piche'}`}>{m.role === 'assistant' ? <Texto t={m.content} /> : <p>{m.content}</p>}</div>)}
        {busy && <div className="burbuja piche pensando" role="status"><span /><span /><span /><em>Piche está pensando…</em></div>}
        <div ref={fin} />
      </div>

      <footer className="piche-pie">
        {err && <p className="err" role="alert">{err}</p>}
        {sinConsultas ? <div className="upsell piche-tope"><strong>Llegaste al tope de este mes</strong>
          {org.plan === 'pro' ? <p className="muted small">Usaste las {uso!.tope} consultas del mes. El 1.º del mes que viene se renuevan.</p>
            : PLANES_ABIERTOS ? <p className="muted small">Por ahora Piche trae {PLAN_INFO.free.pichePorMes} consultas por mes. El 1.º del mes que viene se renuevan.</p>
            : <><p className="muted small">El plan Gratis trae {PLAN_INFO.free.pichePorMes} consultas por mes. Con el plan Pro tenés {PLAN_INFO.pro.pichePorMes}.</p><a className="btn small primary" href={href('plan')} onClick={onCerrar}>Ver plan Pro</a></>}</div>
          : <form className="chat-input" onSubmit={submit}>
            <textarea ref={campo} rows={2} value={txt} maxLength={4000} disabled={!online} placeholder={online ? 'Escribí tu consulta…' : 'Sin conexión: Piche necesita internet'} aria-label="Tu consulta"
              onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void enviar(txt) } }} />
            <button className={`btn primary ${busy ? 'busy' : ''}`} disabled={!online || busy || !txt.trim()} aria-label="Enviar"><Icon n="enviar" /></button>
          </form>}
        <p className="small muted">{quedan !== null && <>Te quedan <b>{quedan}</b> de {uso!.tope} consultas este mes. </>}Piche puede equivocarse. Con agroquímicos seguí el marbete y la receta de tu ingeniero agrónomo.</p>
      </footer>
    </>}
  </>
}
