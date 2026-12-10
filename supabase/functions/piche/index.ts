// POST { org_id, mensajes: [{ role, content }] } con la sesión del usuario → respuesta de Piche, el asistente de IA.
// Variables: ANTHROPIC_API_KEY (la carga Juan en los secrets de Edge Functions).
// SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY las pone Supabase.
//
// 1. Descuenta una consulta del tope del mes (public.piche_consumir). Si no quedan, avisa y no llama a la IA.
// 2. Le pregunta a Claude. Piche puede leer los datos de la empresa con los permisos del usuario (RLS)
//    y buscar en sitios oficiales (SENASA, INTA, etc.).
// 3. Si la IA falla, devuelve la consulta (public.piche_devolver).
import Anthropic from 'npm:@anthropic-ai/sdk@1.17.0'
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import { cors, env, json } from '../_shared/http.ts'
import { ENTIDADES, HERRAMIENTA_DATOS, HERRAMIENTA_WEB, MODELO, SISTEMA, historialValido, resumirRegistros, type Entidad } from '../_shared/piche.ts'

const MAX_VUELTAS = 6

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const auth = req.headers.get('Authorization'); if (!auth) return json({ error: 'Iniciá sesión.' }, 401)
  const asUser = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } } })
  const { data: { user } } = await asUser.auth.getUser(); if (!user) return json({ error: 'Iniciá sesión.' }, 401)
  const { org_id, mensajes } = await req.json().catch(() => ({}))
  if (typeof org_id !== 'string' || !historialValido(mensajes)) return json({ error: 'La consulta no es válida. Probá escribirla de nuevo.' }, 400)

  const { data: uso, error: errUso } = await asUser.rpc('piche_consumir', { p_org: org_id })
  if (errUso) return json({ error: 'No tenés acceso a esta empresa.' }, 403)
  if (!uso.ok) return json({ error: `Ya usaste las ${uso.limite} consultas de este mes.`, limite: true, usadas: uso.usadas, tope: uso.limite }, 429)

  try {
    const texto = await preguntar(mensajes, async (tipo) => {
      // leer_registros: mismos registros que ve el usuario, sin la plata si es Encargado (no puede leer `records` directo).
      const { data, error } = await asUser.rpc('leer_registros', { p_org: org_id, p_entity: tipo, p_limit: 200 })
      if (error) throw error
      return resumirRegistros(((data ?? []) as { id: string; fields: Record<string, unknown> }[]).map((r) => ({ ...r, deleted: false })))
    })
    return json({ respuesta: texto, usadas: uso.usadas, tope: uso.limite })
  } catch (e) {
    console.error('piche', e)
    const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))
    await admin.rpc('piche_devolver', { p_org: org_id })
    const sinSaldo = e instanceof Anthropic.APIError && (e.status === 400 || e.status === 402) && /credit|balance|billing/i.test(e.message)
    return json({ error: sinSaldo ? 'Piche no está disponible en este momento. Avisale al administrador de FincApp.' : 'Piche no pudo responder. Probá de nuevo en un rato; esta consulta no se te descuenta.' }, 502)
  }
})

/** Conversación con Claude: resuelve las lecturas de datos que pida Piche y devuelve el texto final. */
async function preguntar(mensajes: { role: 'user' | 'assistant'; content: string }[], leer: (tipo: Entidad) => Promise<string>): Promise<string> {
  const client = new Anthropic({ apiKey: env('ANTHROPIC_API_KEY') })
  const messages: Anthropic.Beta.BetaMessageParam[] = mensajes.map((m) => ({ role: m.role, content: m.content }))
  const hoy = new Date().toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
    const r = await client.beta.messages.create({
      model: MODELO,
      max_tokens: 16000,
      system: [{ type: 'text', text: SISTEMA, cache_control: { type: 'ephemeral' } }, { type: 'text', text: `Hoy es ${hoy}, hora de Argentina.` }],
      output_config: { effort: 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      tools: [HERRAMIENTA_DATOS, HERRAMIENTA_WEB],
      messages,
    })
    if (r.stop_reason === 'refusal') return 'Prefiero no responder esa consulta. Si es sobre un producto o una plaga, contame el cultivo y lo que estás viendo, y lo vemos juntos.'
    if (r.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: r.content }); continue }
    const usos = r.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
    if (r.stop_reason !== 'tool_use' || usos.length === 0) {
      const texto = r.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('').trim()
      if (!texto) throw new Error(`respuesta vacía (${r.stop_reason})`)
      return r.stop_reason === 'max_tokens' ? texto + '\n\n(La respuesta quedó cortada. Pedime que siga.)' : texto
    }
    messages.push({ role: 'assistant', content: r.content })
    const resultados: Anthropic.Beta.BetaToolResultBlockParam[] = []
    for (const u of usos) {
      const tipo = (u.input as { tipo?: string })?.tipo
      if (u.name !== 'ver_datos' || !ENTIDADES.includes(tipo as Entidad)) { resultados.push({ type: 'tool_result', tool_use_id: u.id, content: 'Herramienta o tipo desconocido.', is_error: true }); continue }
      try { resultados.push({ type: 'tool_result', tool_use_id: u.id, content: await leer(tipo as Entidad) }) }
      catch (e) { console.error('ver_datos', e); resultados.push({ type: 'tool_result', tool_use_id: u.id, content: 'No se pudieron leer los datos.', is_error: true }) }
    }
    messages.push({ role: 'user', content: resultados })
  }
  throw new Error('demasiadas vueltas')
}
