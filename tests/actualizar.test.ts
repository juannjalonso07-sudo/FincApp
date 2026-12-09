import { describe, expect, it, vi } from 'vitest'
vi.stubGlobal('__APP_BUILD__', 0)
const { decidir, POR_GENERACION } = await import('../src/app/actualizar')

const m = (build: number, generacion = 1) => ({ version: `1.0.${build}`, build, generacion, url: 'u', checksum: 'c', apk: 'a' })
describe('actualización de Android', () => {
  it('no hace nada si no hay versión nueva', () => {
    expect(decidir(null, 10, POR_GENERACION + 10)).toBe('nada')
    expect(decidir(m(10), 10, POR_GENERACION + 10)).toBe('nada')
    expect(decidir(m(9), 10, POR_GENERACION + 10)).toBe('nada')
  })
  it('baja solo la web si la parte nativa es la misma', () => {
    expect(decidir(m(12), 10, POR_GENERACION + 10)).toBe('web')
  })
  it('pide el .apk nuevo si cambió la parte nativa', () => {
    expect(decidir(m(12, 2), 10, POR_GENERACION + 10)).toBe('apk')
    expect(decidir(m(12, 2), 10, 2 * POR_GENERACION + 11)).toBe('web')
  })
})
