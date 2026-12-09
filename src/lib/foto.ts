/**
 * Fotos de productos: se achican en el equipo y se guardan como texto (`data:image/jpeg;base64,…`) dentro del registro.
 * Así funcionan sin conexión y viajan con la sincronización de siempre, sin servicio aparte.
 * El servidor rechaza operaciones de más de 64 KB (`too_large`), así que la foto queda bastante por debajo.
 */
export const FOTO_MAX_LADO = 640
export const FOTO_MAX_CHARS = 48_000

/** Medidas para que el lado más largo no pase de `max`, sin agrandar nunca. */
export function medidasAchicadas(w: number, h: number, max = FOTO_MAX_LADO): { w: number; h: number } {
  if (!(w > 0) || !(h > 0)) return { w: 0, h: 0 }
  const k = Math.min(1, max / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}

/** Una foto guardada es válida si es una imagen en data URL y entra en el límite. */
export const fotoValida = (f: unknown): f is string =>
  typeof f === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f) && f.length <= FOTO_MAX_CHARS

function cargarImagen(file: Blob): Promise<HTMLImageElement> {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(file), img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); ok(img) }
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('No pudimos abrir esa imagen. Probá con otra foto.')) }
    img.src = url
  })
}

/** Achica la foto (cámara o galería) hasta que entre en `FOTO_MAX_CHARS`, bajando calidad y, si hace falta, tamaño. */
export async function achicarFoto(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Elegí un archivo de imagen (una foto).')
  const img = await cargarImagen(file)
  let lado = FOTO_MAX_LADO
  for (let intento = 0; intento < 4; intento++, lado = Math.round(lado * 0.75)) {
    const { w, h } = medidasAchicadas(img.naturalWidth, img.naturalHeight, lado)
    if (!w) break
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h
    const ctx = cv.getContext('2d'); if (!ctx) break
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h)   // los PNG transparentes no quedan negros en JPEG
    ctx.drawImage(img, 0, 0, w, h)
    for (const q of [0.8, 0.7, 0.6, 0.5]) {
      const url = cv.toDataURL('image/jpeg', q)
      if (url.length <= FOTO_MAX_CHARS) return url
    }
  }
  throw new Error('No pudimos achicar esa foto. Probá con otra.')
}
