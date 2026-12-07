import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useAuth } from '../AuthProvider'
import { supabase } from '../../supabase/client'
import { href } from '../router'
import { PLAN_INFO } from '../../plans/plans'
import { Icon } from '../../ui/icons'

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

export function Piche() {
  const a = useAuth(), org = a.org!
  const [chat, setChat] = useState<Msg[]>(() => leerChat(org.id)), [txt, setTxt] = useState(''), [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null), [uso, setUso] = useState<{ usadas: number; tope: number } | null>(null), [online, setOnline] = useState(navigator.onLine)
  const fin = useRef<HTMLDivElement>(null)
  const nube = a.mode === 'cloud' && !!supabase

  useEffect(() => { localStorage.setItem(clave(org.id), JSON.stringify(chat.slice(-60))) }, [chat, org.id])
  useEffect(() => { fin.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [chat.length, busy])
  useEffect(() => { const on = () => setOnline(true), off = () => setOnline(false); addEventListener('online', on); addEventListener('offline', off); return () => { removeEventListener('online', on); removeEventListener('offline', off) } }, [])
  useEffect(() => {
    if (!nube || !online) return
    void supabase!.rpc('piche_estado', { p_org: org.id }).then(({ data }) => { if (data) setUso({ usadas: data.usadas, tope: data.limite }) })
  }, [nube, online, org.id])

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
      setChat([...nuevo, { role: 'assistant', content: data.respuesta }]); setUso({ usadas: data.usadas, tope: data.tope })
    } catch (e: any) { setChat(chat); setTxt(q); setErr(e.message) } finally { setBusy(false) }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void enviar(txt) }

  return <div className="page piche">
    <div className="between"><h1>Piche</h1>{chat.length > 0 && !busy && <button className="btn small ghost" onClick={() => { setChat([]); setErr(null) }}>Nueva conversación</button>}</div>
    <p className="muted">Tu asistente del campo. Preguntale sobre plagas, curaciones, riego, cosecha, mercados o cómo usar FincApp. También puede mirar lo que cargaste en la app.</p>

    {!nube ? <section className="card"><p>Piche necesita la nube: iniciá sesión con tu cuenta para usarlo.</p></section> : <>
      <section className="card chat" aria-live="polite">
        {chat.length === 0 && <div className="chat-vacio"><p><strong>¡Hola! Soy Piche.</strong> ¿En qué te doy una mano?</p>
          <div className="chips">{IDEAS.map((i) => <button key={i} className="chip" disabled={!online || busy || sinConsultas} onClick={() => void enviar(i)}>{i}</button>)}</div></div>}
        {chat.map((m, i) => <div key={i} className={`burbuja ${m.role === 'user' ? 'yo' : 'piche'}`}>{m.role === 'assistant' ? <Texto t={m.content} /> : <p>{m.content}</p>}</div>)}
        {busy && <div className="burbuja piche pensando" role="status"><span /><span /><span /><em>Piche está pensando…</em></div>}
        <div ref={fin} />
      </section>

      {err && <p className="err" role="alert">{err}</p>}
      {sinConsultas ? <section className="card upsell"><h2>Llegaste al tope de este mes</h2>
        {org.plan === 'pro' ? <p className="muted">Usaste las {uso!.tope} consultas del mes. El 1.º del mes que viene se renuevan.</p>
          : <><p className="muted">El plan Gratis trae {PLAN_INFO.free.pichePorMes} consultas por mes. Con el plan Pro tenés {PLAN_INFO.pro.pichePorMes}.</p><a className="btn primary" href={href('plan')}>Ver plan Pro</a></>}</section>
        : <form className="chat-input" onSubmit={submit}>
          <textarea rows={2} value={txt} maxLength={4000} disabled={!online} placeholder={online ? 'Escribí tu consulta…' : 'Sin conexión: Piche necesita internet'} aria-label="Tu consulta"
            onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void enviar(txt) } }} />
          <button className={`btn primary ${busy ? 'busy' : ''}`} disabled={!online || busy || !txt.trim()} aria-label="Enviar"><Icon n="enviar" /></button>
        </form>}
      <p className="small muted">{quedan !== null && <>Te quedan <b>{quedan}</b> de {uso!.tope} consultas este mes. </>}Piche puede equivocarse. Con agroquímicos seguí siempre el marbete y la receta de tu ingeniero agrónomo.</p>
    </>}
  </div>
}
