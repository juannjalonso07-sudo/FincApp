import { describe, it, expect } from 'vitest'
import { climaDeHora, juntarPuntos, metAPuntos, rumbo, type MetRespuesta } from '../src/app/clima-met'
import { lineasCambios, titulo, type FilaHistorial, type Nombres } from '../src/domain/correcciones'

const base = Date.parse('2026-12-10T12:00:00Z')
const met = (n: number, extra: Record<string, number> = {}, simbolo = 'clearsky_day'): MetRespuesta => ({ properties: { timeseries: Array.from({ length: n }, (_, h) => ({
  time: new Date(base + h * 36e5).toISOString(),
  data: { instant: { details: { air_temperature: 20 + h, wind_speed: 2.5, wind_from_direction: 225, relative_humidity: 40.4, cloud_area_fraction: 10, ...extra } }, next_1_hours: { summary: { symbol_code: simbolo } } },
})).concat([{ time: new Date(base + n * 36e5 + 6 * 36e5).toISOString(), data: { instant: { details: { air_temperature: 5, wind_speed: 1 } } } } as never]) } })

describe('clima de MET para la cura', () => {
  it('pasa a km/h, rumbo de 8, humedad y cielo; descarta el tramo de 6 h', () => {
    const p = metAPuntos(met(3))
    expect(p).toHaveLength(3)
    expect(p[0]).toEqual({ t: base, viento: 9, dir: 'SO', temp: 20, hum: 40, cielo: 'Soleado' })
    expect(metAPuntos(met(1, { cloud_area_fraction: 50 }))[0].cielo).toBe('Parcialmente nublado')
    expect(metAPuntos(met(1, {}, 'lightrain'))[0].cielo).toBe('Llovizna')
    expect([0, 22, 46, 180, 350].map(rumbo)).toEqual(['N', 'N', 'NE', 'S', 'N'])
  })

  it('toma la hora más cercana, y nada si no hay dato a menos de 90 minutos', () => {
    const p = metAPuntos(met(3))
    expect(climaDeHora(p, base + 100 * 6e4)?.temp).toBe(22)
    expect(climaDeHora(p, base - 80 * 6e4)?.temp).toBe(20)
    expect(climaDeHora(p, base - 120 * 6e4)).toBeNull()
  })

  it('guarda las horas ya pasadas de las últimas 24 h y lo nuevo gana', () => {
    const viejo = [{ t: base - 30 * 36e5, temp: 1 }, { t: base - 2 * 36e5, temp: 2 }, { t: base, temp: 3 }]
    expect(juntarPuntos(viejo, [{ t: base, temp: 9 }], base)).toEqual([{ t: base - 2 * 36e5, temp: 2 }, { t: base, temp: 9 }])
  })
})

const N: Nombres = { persona: (u) => (u === 'u1' ? 'Pedro' : 'El sistema'), producto: (id) => ({ a: 'Captan', b: 'Abamectina' }[id]), finca: () => 'Los Álamos', cuadros: (ids) => ids.join(', ') }
describe('historial de cambios, legible', () => {
  it('cuenta qué productos se agregaron, quitaron o cambiaron de dosis, y los demás campos con antes y después', () => {
    const f: FilaHistorial = { accion: 'correccion', user_id: 'u1', at: '2026-12-10T15:00:00Z', cambios: {
      items: { antes: [{ p: 'a', dosis: 1 }, { p: 'b', dosis: 0.5 }], despues: [{ p: 'a', dosis: 1.5, plaga: 'Sarna' }, { p: 'c', dosis: 2, car: { n: 'Cobre', c: 7, e: 14 } }] },
      fecha: { antes: '2026-12-01', despues: '2026-12-02' },
      clima: { antes: { viento: 8, dir: 'SO' }, despues: {} },
      caldo: { antes: 1500, despues: null },
    } }
    expect(titulo(f, N)).toBe('Pedro corrigió')
    expect(lineasCambios(f, N)).toEqual([
      'Fecha: 1 dic 2026 → 2 dic 2026', 'Caldo (L/ha): 1500 → (vacío)', 'Clima: Viento 8 km/h del SO → (vacío)',
      'Dosis de Captan: 1 → 1,5', 'Plaga de Captan: (vacío) → Sarna', 'Agregó Cobre (2)', 'Quitó Abamectina (0,5)',
    ])
    const lote: FilaHistorial = { ...f, cambios: { items: { antes: [{ p: 'a', dosis: 1, lote: { l: 'L1', vto: '2027-03-01' } }], despues: [{ p: 'a', dosis: 1, lote: { l: 'L2', vto: '2027-05-01' } }] } } }
    expect(lineasCambios(lote, N)).toEqual(['Lote de Captan: L1, vence 1 mar 2027 → L2, vence 1 may 2027'])
    expect(titulo({ ...f, accion: 'anulacion', user_id: null }, N)).toBe('El sistema anuló')
  })
})
