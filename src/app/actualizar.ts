// Actualización automática al abrir la app instalada.
// - Windows (Tauri): el plugin updater lee latest.json del último release, baja el instalador firmado y lo instala solo.
// - Android (Capacitor): baja el paquete web nuevo (android-web.json + .zip del último release) y lo aplica al volver a
//   abrir o al tocar "Actualizar ahora". Si cambió la parte nativa (generación), avisa que hay que bajar el .apk nuevo.
// - Navegador: nada (el service worker ya se actualiza solo).
import { Capacitor } from '@capacitor/core'

export type EstadoActualizacion =
  | { tipo: 'nada' }
  | { tipo: 'lista'; version: string; aplicar: () => Promise<void> }
  | { tipo: 'apk'; version: string; url: string }

let estado: EstadoActualizacion = { tipo: 'nada' }
const subs = new Set<() => void>()
const cambiar = (e: EstadoActualizacion) => { estado = e; subs.forEach((f) => f()) }
export const estadoActualizacion = () => estado
export function alCambiarActualizacion(f: () => void) { subs.add(f); return () => { subs.delete(f) } }

/** Número de build con el que se armó esta versión (corrida de GitHub Actions). 0 en desarrollo y en la web. */
export const BUILD: number = __APP_BUILD__
/** En Android el versionCode es GENERACION * 100000 + build: la generación sube cuando cambia la parte nativa. */
export const POR_GENERACION = 100000
const REPO = import.meta.env.VITE_REPO || 'juannjalonso07-sudo/FincApp'

export type Manifiesto = { version: string; build: number; generacion: number; url: string; checksum: string; apk: string }

/** Qué hacer con el paquete publicado, según el build de la web que corre y el versionCode del .apk instalado. */
export function decidir(m: Manifiesto | null, buildActual: number, versionCode: number): 'nada' | 'web' | 'apk' {
  if (!m || !(m.build > buildActual)) return 'nada'
  if (m.generacion > Math.floor(versionCode / POR_GENERACION)) return 'apk'
  return 'web'
}

let iniciado = false, ultima = 0
const CADA = 6 * 36e5   // en Android, al volver a la app se revisa de nuevo si pasaron 6 horas (para el aviso de versión nueva)
export async function buscarActualizacion() {
  if (iniciado) return
  iniciado = true
  await revisar()
  if (Capacitor.getPlatform() === 'android') {
    const { App } = await import('@capacitor/app')
    await App.addListener('appStateChange', ({ isActive }) => { if (isActive && estado.tipo === 'nada' && Date.now() - ultima > CADA) void revisar() })
  }
}
async function revisar() {
  ultima = Date.now()
  try {
    if ('__TAURI_INTERNALS__' in window) await windows()
    else if (Capacitor.getPlatform() === 'android') await android()
  } catch (e) { console.warn('No se pudo buscar actualizaciones', e) }   // sin señal: se intenta la próxima vez
}

async function windows() {
  const { check } = await import('@tauri-apps/plugin-updater')
  const u = await check()
  if (!u) return
  await u.download()
  cambiar({ tipo: 'lista', version: u.version, aplicar: async () => {
    await u.install()   // en Windows cierra la app, instala en modo silencioso y la vuelve a abrir
    const { relaunch } = await import('@tauri-apps/plugin-process'); await relaunch()
  } })
}

async function android() {
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater')
  await CapacitorUpdater.notifyAppReady()   // si una versión nueva no llega a esto, el plugin vuelve sola a la anterior
  const { CapacitorHttp } = await import('@capacitor/core')
  const r = await CapacitorHttp.get({ url: `https://github.com/${REPO}/releases/latest/download/android-web.json` })
  if (r.status !== 200) return
  const m = (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as Manifiesto
  const { App } = await import('@capacitor/app')
  const que = decidir(m, BUILD, Number((await App.getInfo()).build))
  if (que === 'apk') return cambiar({ tipo: 'apk', version: m.version, url: m.apk })
  if (que !== 'web') return
  const b = await CapacitorUpdater.download({ url: m.url, version: m.version, checksum: m.checksum })
  await CapacitorUpdater.next({ id: b.id })   // se aplica sola la próxima vez que se abra la app
  cambiar({ tipo: 'lista', version: m.version, aplicar: () => CapacitorUpdater.set({ id: b.id }) })
}
