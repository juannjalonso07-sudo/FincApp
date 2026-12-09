// Avisos al celular: notificaciones LOCALES (gratis, sin servidor y sin internet).
// - Android (app instalada): se programan en el propio teléfono con @capacitor/local-notifications. Llegan aunque
//   FincApp esté cerrada y aunque no haya señal, y sobreviven a un reinicio del teléfono.
// - Navegador / app instalada desde el navegador: solo mientras FincApp está abierta (la web no puede programar avisos).
// - Windows: todavía no (el WebView de Windows no muestra notificaciones web; haría falta un plugin de Tauri).
// Qué avisar y cuándo se decide en src/domain/avisos.ts.
import { Capacitor } from '@capacitor/core'
import { PREF_INICIAL, idDeClave, planAvisos, repartir, type AvisoCel, type DatosAvisos, type PrefAvisos } from '../domain/avisos'
import { go } from './router'

const K_PREF = 'fincapp.avisos', K_PROG = 'fincapp.avisos.prog', K_ENV = 'fincapp.avisos.env'
const ls = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? { ...d, ...JSON.parse(v) } : d } catch { return d } }
const guardar = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* sin lugar: no pasa nada */ } }

export type Soporte = 'android' | 'web' | null
export function soporte(): Soporte {
  if (Capacitor.getPlatform() === 'android') return 'android'
  if ('__TAURI_INTERNALS__' in window) return null
  return typeof Notification !== 'undefined' ? 'web' : null
}

/** Preferencias de este equipo (no se sincronizan: cada celular decide sus avisos). */
export const prefAvisos = (): PrefAvisos => ls(K_PREF, PREF_INICIAL)
/** ¿La persona ya eligió algo (activar o "ahora no")? Si no, se le ofrece activarlos. */
export const yaDecidio = () => { try { return localStorage.getItem(K_PREF) != null } catch { return true } }
const subs = new Set<() => void>()
export function alCambiarPref(f: () => void) { subs.add(f); return () => { subs.delete(f) } }
export function guardarPref(p: PrefAvisos) { guardar(K_PREF, p); subs.forEach((f) => f()) }

export type Permiso = 'granted' | 'denied' | 'prompt'
const LN = () => import('@capacitor/local-notifications').then((m) => m.LocalNotifications)

export async function permiso(): Promise<Permiso> {
  const s = soporte()
  if (s === 'android') { const r = (await (await LN()).checkPermissions()).display; return r === 'granted' ? 'granted' : r === 'denied' ? 'denied' : 'prompt' }
  if (s === 'web') return Notification.permission === 'default' ? 'prompt' : Notification.permission
  return 'denied'
}
export async function pedirPermiso(): Promise<Permiso> {
  const s = soporte()
  if (s === 'android') { const r = (await (await LN()).requestPermissions()).display; return r === 'granted' ? 'granted' : 'denied' }
  if (s === 'web') { const r = await Notification.requestPermission(); return r === 'default' ? 'prompt' : r }
  return 'denied'
}

/** Activa los avisos: pide permiso y guarda la preferencia. Devuelve false si el permiso se negó. */
export async function activar(): Promise<boolean> {
  const p = await pedirPermiso()
  guardarPref({ ...prefAvisos(), on: p === 'granted' })
  return p === 'granted'
}

// ---------- Android ----------
const CANALES = [
  { id: 'heladas', name: 'Heladas', description: 'Pronóstico de helada para la noche', importance: 4 as const },
  { id: 'avisos', name: 'Carencias y tareas', description: 'Fin de carencia y tareas del día', importance: 3 as const },
  { id: 'version', name: 'Versión nueva', description: 'Cuando hay que instalar FincApp de nuevo', importance: 3 as const },
]
const canal = (a: AvisoCel) => (a.tipo === 'helada' ? 'heladas' : a.tipo === 'version' ? 'version' : 'avisos')
let listo = false
async function prepararAndroid() {
  const ln = await LN()
  if (listo) return ln
  listo = true
  for (const c of CANALES) await ln.createChannel({ ...c, visibility: 1, vibration: true })
  // Tocar el aviso abre la pantalla que corresponde (también si la app estaba cerrada).
  await ln.addListener('localNotificationActionPerformed', (e) => { const x = e.notification.extra ?? {}; if (x.ir) go(x.ir, { f: x.f }) })
  return ln
}
const aNativo = (a: AvisoCel, ya: boolean) => ({
  id: idDeClave(a.clave), title: a.titulo, body: a.cuerpo, largeBody: a.cuerpo, channelId: canal(a), autoCancel: true,
  extra: { ir: a.ir, f: a.fincaId, clave: a.clave },
  // Alarma no exacta: puede llegar unos minutos tarde, pero no pide el permiso especial de "Alarmas y recordatorios".
  ...(ya ? {} : { schedule: { at: new Date(a.at), allowWhileIdle: true }, isExactNotification: false }),
})

// ---------- Navegador ----------
let pendientesWeb: AvisoCel[] = [], reloj: ReturnType<typeof setInterval> | null = null
async function mostrarWeb(a: AvisoCel) {
  const opts = { body: a.cuerpo, icon: `${import.meta.env.BASE_URL}icon-192.png`, tag: a.clave }
  try { const n = new Notification(a.titulo, opts); n.onclick = () => { window.focus(); go(a.ir, { f: a.fincaId }); n.close() } }
  catch { (await navigator.serviceWorker?.getRegistration())?.showNotification(a.titulo, opts) }   // Chrome en Android no deja usar new Notification
}
function tic() {
  const ahora = Date.now(), env = ls<Record<string, number>>(K_ENV, {})
  const toca = pendientesWeb.filter((a) => a.at <= ahora); if (!toca.length) return
  pendientesWeb = pendientesWeb.filter((a) => a.at > ahora)
  for (const a of toca) { env[a.clave] = ahora; void mostrarWeb(a) }
  guardar(K_ENV, env)
}

/** Vuelve a calcular y programar todos los avisos. Se llama al abrir la app y cada vez que cambian los datos. */
export async function reprogramar(d: DatosAvisos): Promise<void> {
  const s = soporte(); if (!s) return
  const pref = prefAvisos(), on = pref.on && (await permiso()) === 'granted'
  const plan = on ? planAvisos(d, pref) : []
  const env0 = ls<Record<string, number>>(K_ENV, {})
  if (s === 'android') {
    const ln = await prepararAndroid()
    const r = repartir(plan, ls<Record<string, number>>(K_PROG, {}), env0)
    const pend = (await ln.getPending()).notifications
    if (pend.length) await ln.cancel({ notifications: pend.map((n) => ({ id: n.id })) })
    if (r.programar.length || r.ahora.length) await ln.schedule({ notifications: [...r.programar.map((a) => aNativo(a, false)), ...r.ahora.map((a) => aNativo(a, true))] })
    guardar(K_PROG, Object.fromEntries(r.programar.map((a) => [a.clave, a.at])))
    guardar(K_ENV, r.enviados)
    return
  }
  // Web: lo que pasó con la app cerrada no se muestra después (salvo helada de esta noche y versión nueva).
  const r = repartir(plan, {}, env0)
  pendientesWeb = r.programar
  for (const a of r.ahora) void mostrarWeb(a)
  guardar(K_ENV, r.enviados)
  if (!reloj && on) reloj = setInterval(tic, 60_000)
}
