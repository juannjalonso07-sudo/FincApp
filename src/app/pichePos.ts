/** Dónde va el botón flotante de Piche. Se guarda el lado (izquierda o derecha) y la altura como fracción
 *  de la pantalla, así sigue en un lugar parecido si se gira el celular o se cambia el tamaño de la ventana. */
export interface PosBoton { lado: 'izq' | 'der'; y: number }
export const MARGEN = 14, ARRIBA = 12

const limitar = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max))

/** Al soltar el botón: se pega al costado más cercano, a la altura donde quedó, sin taparse con la barra de abajo. */
export function soltarBoton(centroX: number, centroY: number, anchoPantalla: number, altoPantalla: number, tam: number, abajo: number): PosBoton {
  const top = limitar(centroY - tam / 2, ARRIBA, altoPantalla - tam - abajo)
  return { lado: centroX < anchoPantalla / 2 ? 'izq' : 'der', y: altoPantalla > 0 ? top / altoPantalla : 0 }
}

/** Distancia desde arriba, en píxeles, para una posición guardada (siempre dentro de la pantalla). */
export const topDe = (p: PosBoton, altoPantalla: number, tam: number, abajo: number) => limitar(p.y * altoPantalla, ARRIBA, altoPantalla - tam - abajo)

export function leerPos(raw: string | null): PosBoton | null {
  try {
    const p = JSON.parse(raw ?? 'null')
    return p && (p.lado === 'izq' || p.lado === 'der') && typeof p.y === 'number' && p.y >= 0 && p.y <= 1 ? { lado: p.lado, y: p.y } : null
  } catch { return null }
}
