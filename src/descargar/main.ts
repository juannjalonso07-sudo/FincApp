// Página pública de descarga (descargar/index.html). Sin React: carga rápido aun con poca señal.
import '@fontsource-variable/plus-jakarta-sans'
import '../ui/tokens.css'
import './descargar.css'
import { LOGO } from '../ui/Logo'
import { ORDEN, detectarPlataforma, leerRelease, megas, versionPorDefecto, type Plataforma, type Version } from './plataforma'

const REPO = import.meta.env.VITE_REPO || 'juannjalonso07-sudo/FincApp'
const APP = import.meta.env.BASE_URL   // la app web está en la raíz del sitio

document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'

const logo = (size: number) => `<svg class="logo" width="${size}" height="${size}" viewBox="80 80 352 352" aria-hidden="true">
  <path d="${LOGO.F}" fill="var(--logo-forest)"/>${LOGO.surcos.map((d) => `<path d="${d}" fill="var(--logo-forest)"/>`).join('')}
  <path d="${LOGO.hoja}" fill="var(--logo-leaf)"/></svg>`

const ICONOS = {
  android: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.6 9.48l1.84-3.18a.38.38 0 0 0-.66-.38l-1.86 3.22a11.4 11.4 0 0 0-9.84 0L5.22 5.92a.38.38 0 0 0-.66.38L6.4 9.48A10.8 10.8 0 0 0 1 18h22a10.8 10.8 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z"/></svg>',
  ios: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 18.5h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  windows: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 5.5l7.5-1v7H3zm8.5-1.2L21 3v8.5h-9.5zM3 12.5h7.5v7L3 18.5zm8.5 0H21V21l-9.5-1.3z"/></svg>',
  compartir: '<svg class="inline" viewBox="0 0 24 24" aria-label="Compartir"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  bajar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
}

function tarjeta(p: Exclude<Plataforma, 'otra'>, v: Version, mia: boolean): string {
  const marca = mia ? '<span class="mia">Tu equipo</span>' : ''
  if (p === 'android') {
    const apk = v.android
    return `<article class="plat ${mia ? 'destacada' : ''}" id="android">
      <header>${ICONOS.android}<h2>Android</h2>${marca}</header>
      ${apk ? `<a class="btn primary" href="${apk.url}" download>${ICONOS.bajar}Descargar para Android <small>${megas(apk.bytes)}</small></a>
      <ol>
        <li>Abrí el archivo que se descargó.</li>
        <li>Si el celular pregunta, tocá <b>Configuración</b> y activá <b>Permitir de esta fuente</b>.</li>
        <li>Tocá <b>Instalar</b>. Listo: FincApp queda con las demás apps.</li>
      </ol>
      <details><summary>¿Preferís no descargar archivos?</summary>` : ''}
      <p class="alt">Abrí <a href="${APP}">FincApp</a> en <b>Chrome</b>, tocá el menú <b>⋮</b> y elegí <b>Instalar app</b>.</p>
      ${apk ? '</details>' : `<a class="btn primary" href="${APP}">Abrir FincApp en Chrome</a>`}
    </article>`
  }
  if (p === 'ios') {
    return `<article class="plat ${mia ? 'destacada' : ''}" id="iphone">
      <header>${ICONOS.ios}<h2>iPhone y iPad</h2>${marca}</header>
      <a class="btn primary" href="${APP}">Abrir FincApp en Safari</a>
      <ol>
        <li>Con FincApp abierta en <b>Safari</b>, tocá <b>Compartir</b> ${ICONOS.compartir}.</li>
        <li>Bajá y elegí <b>Agregar a inicio</b>.</li>
        <li>Tocá <b>Agregar</b>. Queda un ícono como cualquier app, y funciona sin señal.</li>
      </ol>
      <p class="nota">Pronto también en la App Store.</p>
    </article>`
  }
  const exe = v.windows
  return `<article class="plat ${mia ? 'destacada' : ''}" id="windows">
    <header>${ICONOS.windows}<h2>Windows</h2>${marca}</header>
    ${exe ? `<a class="btn primary" href="${exe.url}" download>${ICONOS.bajar}Descargar para Windows <small>${megas(exe.bytes)}</small></a>
    <ol>
      <li>Abrí el instalador que se descargó.</li>
      <li>Si Windows avisa <b>"Windows protegió su PC"</b>, tocá <b>Más información</b> y después <b>Ejecutar de todas formas</b>.</li>
      <li>Seguí los pasos. FincApp queda en el menú Inicio.</li>
    </ol>` : `<a class="btn primary" href="${APP}">Usar FincApp en el navegador</a><p class="nota">El instalador para Windows estará disponible muy pronto.</p>`}
  </article>`
}

function pintar(v: Version) {
  const mia = detectarPlataforma(navigator.userAgent, navigator.maxTouchPoints)
  const orden = ORDEN[mia]
  document.getElementById('pagina')!.innerHTML = `
  <main>
    <section class="hero">
      ${logo(72)}
      <h1>FincApp</h1>
      <p class="bajada">El cuaderno de campo para productores. Curas, cosechas, riego y precios, todo en el celular, <b>aunque no haya señal</b>.</p>
      <ul class="sellos"><li>Gratis para empezar</li><li>Funciona sin internet</li><li>Celular y computadora</li></ul>
    </section>
    <section class="plats" aria-label="Elegí tu equipo">
      ${orden.map((p) => tarjeta(p, v, p === mia)).join('')}
    </section>
    <p class="web">¿Otro equipo, Mac o Linux? <a href="${APP}">Usá FincApp directo en el navegador</a>, sin instalar nada.</p>
    <footer>
      ${v.nombre ? `<span>Versión ${v.nombre.replace(/^v/, '')}</span> · ` : ''}
      <a href="${APP}#/legal?d=terminos">Términos</a> · <a href="${APP}#/legal?d=privacidad">Privacidad</a>
    </footer>
  </main>`
}

pintar(versionPorDefecto(REPO))
fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } })
  .then((r) => (r.status === 404 ? {} : r.ok ? r.json() : Promise.reject(r.status)))   // 404 = todavía no hay versión publicada
  .then((r) => pintar(leerRelease(r)))
  .catch(() => { /* sin GitHub: quedan las direcciones fijas */ })
