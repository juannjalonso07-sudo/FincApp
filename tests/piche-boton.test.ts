import { describe, it, expect } from 'vitest'
import { leerPos, soltarBoton, topDe } from '../src/app/pichePos'

describe('botón flotante de Piche', () => {
  it('al soltarlo se pega al costado más cercano', () => {
    expect(soltarBoton(50, 400, 390, 800, 56, 84).lado).toBe('izq')
    expect(soltarBoton(300, 400, 390, 800, 56, 84).lado).toBe('der')
  })
  it('no se va de la pantalla ni tapa la barra de abajo', () => {
    const abajo = soltarBoton(300, 799, 390, 800, 56, 84)
    expect(topDe(abajo, 800, 56, 84)).toBe(800 - 56 - 84)
    expect(topDe(soltarBoton(300, -50, 390, 800, 56, 84), 800, 56, 84)).toBe(12)
  })
  it('si la pantalla cambia de tamaño sigue adentro', () => {
    const p = soltarBoton(300, 700, 390, 800, 56, 84)
    expect(topDe(p, 400, 56, 84)).toBeLessThanOrEqual(400 - 56 - 84)
  })
  it('ignora una posición guardada rota', () => {
    expect(leerPos('{"lado":"der","y":0.5}')).toEqual({ lado: 'der', y: 0.5 })
    expect(leerPos('basura')).toBeNull()
    expect(leerPos('{"lado":"arriba","y":0.5}')).toBeNull()
    expect(leerPos(null)).toBeNull()
  })
})
