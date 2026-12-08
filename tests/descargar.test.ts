import { describe, expect, it } from 'vitest'
import { detectarPlataforma, leerRelease, versionPorDefecto, megas } from '../src/descargar/plataforma'

describe('página de descarga', () => {
  it('reconoce el equipo', () => {
    expect(detectarPlataforma('Mozilla/5.0 (Linux; Android 14; SM-A145M) Chrome/131')).toBe('android')
    expect(detectarPlataforma('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari')).toBe('ios')
    expect(detectarPlataforma('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 5)).toBe('ios')
    expect(detectarPlataforma('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 0)).toBe('otra')
    expect(detectarPlataforma('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131')).toBe('windows')
  })
  it('lee los instaladores publicados y deja afuera los que faltan', () => {
    const v = leerRelease({ tag_name: 'v1.0.0', assets: [{ name: 'FincApp-Windows.exe', browser_download_url: 'https://x/w.exe', size: 5 * 1048576 }] })
    expect(v).toEqual({ nombre: 'v1.0.0', windows: { url: 'https://x/w.exe', bytes: 5 * 1048576 }, android: null })
    expect(megas(v.windows!.bytes)).toBe('5 MB')
  })
  it('sin conexión con GitHub usa las direcciones fijas de la última versión', () => {
    expect(versionPorDefecto('a/B').android!.url).toBe('https://github.com/a/B/releases/latest/download/FincApp-Android.apk')
  })
})
