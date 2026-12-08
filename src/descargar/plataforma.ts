// Lógica pura de la página de descarga: qué equipo tiene la persona y qué archivos hay en la última versión publicada.
export type Plataforma = 'android' | 'ios' | 'windows' | 'otra'

/** Detecta el sistema por el navegador. El iPad moderno se presenta como Mac, por eso se mira si tiene pantalla táctil. */
export function detectarPlataforma(ua: string, tactil = 0): Plataforma {
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && tactil > 1)) return 'ios'
  if (/windows/i.test(ua)) return 'windows'
  return 'otra'
}

export const ORDEN: Record<Plataforma, Array<Exclude<Plataforma, 'otra'>>> = {
  android: ['android', 'ios', 'windows'],
  ios: ['ios', 'android', 'windows'],
  windows: ['windows', 'android', 'ios'],
  otra: ['android', 'ios', 'windows'],
}

export type Archivo = { url: string; bytes: number | null }
export type Version = { nombre: string | null; windows: Archivo | null; android: Archivo | null }

/** Nombres fijos de los instaladores en cada versión publicada (los pone .github/workflows/release.yml). */
export const ARCHIVOS = { windows: 'FincApp-Windows.exe', android: 'FincApp-Android.apk' } as const

/** Direcciones fijas que siempre apuntan a la última versión: se usan si no se pudo consultar GitHub. */
export function versionPorDefecto(repo: string): Version {
  const base = `https://github.com/${repo}/releases/latest/download/`
  return { nombre: null, windows: { url: base + ARCHIVOS.windows, bytes: null }, android: { url: base + ARCHIVOS.android, bytes: null } }
}

type Release = { tag_name?: string; assets?: Array<{ name: string; browser_download_url: string; size: number }> }
/** Arma la versión a partir de la respuesta de la API de GitHub. Si un instalador no está publicado, queda en null. */
export function leerRelease(r: Release): Version {
  const buscar = (n: string): Archivo | null => {
    const a = r.assets?.find((x) => x.name === n)
    return a ? { url: a.browser_download_url, bytes: a.size } : null
  }
  return { nombre: r.tag_name ?? null, windows: buscar(ARCHIVOS.windows), android: buscar(ARCHIVOS.android) }
}

export const megas = (b: number | null) => (b == null ? '' : `${(b / 1048576).toLocaleString('es-AR', { maximumFractionDigits: 0 })} MB`)
