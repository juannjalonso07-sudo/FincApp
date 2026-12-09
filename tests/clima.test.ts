import { describe, it, expect, beforeAll } from 'vitest'
import { metADias, metUrl, type MetRespuesta } from '../src/app/clima-met'
import { alertas } from '../src/app/pages/Clima'

beforeAll(() => { process.env.TZ = 'America/Argentina/Mendoza' })

/** Arma una respuesta con la forma de Locationforecast 2.0: horaria las primeras horas y después cada 6 h. */
function met(puntos: { h: number; t: number; v?: number; g?: number; r1?: number; r6?: number; s?: string; max6?: number; min6?: number }[]): MetRespuesta {
  const base = Date.parse('2026-12-10T03:00:00Z') // 00:00 en Mendoza
  return { properties: { timeseries: puntos.map((p) => ({
    time: new Date(base + p.h * 36e5).toISOString(),
    data: {
      instant: { details: { air_temperature: p.t, wind_speed: p.v ?? 1, ...(p.g != null ? { wind_speed_of_gust: p.g } : {}) } },
      ...(p.r1 != null ? { next_1_hours: { details: { precipitation_amount: p.r1 }, summary: { symbol_code: p.s ?? 'cloudy' } } } : {}),
      ...(p.r6 != null ? { next_6_hours: { details: { precipitation_amount: p.r6, air_temperature_max: p.max6 ?? p.t, air_temperature_min: p.min6 ?? p.t }, summary: { symbol_code: p.s ?? 'cloudy' } } } : {}),
    },
  })) } }
}

describe('Clima con MET Norway', () => {
  it('redondea las coordenadas a 4 decimales, como pide MET', () => {
    expect(metUrl(-33.123456, -69.98765)).toBe('https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=-33.1235&lon=-69.9877')
  })

  it('arma días locales con mínima, máxima y lluvia sin sumar dos veces', () => {
    const pts = []
    for (let h = 0; h < 24; h++) pts.push({ h, t: h === 6 ? -1 : h === 15 ? 25 : 10, r1: 0.5, r6: 3 })      // día 1 horario: 24 × 0,5 = 12 mm (el r6 se ignora)
    for (let h = 24; h < 48; h += 6) pts.push({ h, t: 12, r6: 2, max6: h === 36 ? 30 : 15, min6: h === 24 ? 4 : 8 }) // día 2 cada 6 h: 4 × 2 = 8 mm
    const D = metADias(met(pts))
    expect(D.time).toEqual(['2026-12-10', '2026-12-11'])
    expect(D.tmin).toEqual([-1, 4])
    expect(D.tmax).toEqual([25, 30])
    expect(D.lluvia).toEqual([12, 8])
  })

  it('detecta tormentas y usa ráfagas si están, si no el viento sostenido', () => {
    const pts = []
    for (let h = 0; h < 24; h += 6) pts.push({ h, t: 15, v: h === 12 ? 10 : 2, r6: 0, s: h === 18 ? 'heavyrainandthunder' : 'cloudy' })
    for (let h = 24; h < 48; h += 6) pts.push({ h, t: 15, v: 3, g: h === 30 ? 20 : 5, r6: 0 })
    const D = metADias(met(pts))
    expect(D.tormenta).toEqual([true, false])
    expect(Math.round(D.viento[0])).toBe(36)
    expect(D.rafaga).toEqual([null, 72])
    const a = alertas(D).map((x) => x.t)
    expect(a.some((t) => t.startsWith('Tormenta'))).toBe(true)
    expect(a.filter((t) => t.startsWith('Viento fuerte'))).toHaveLength(2)
  })

  it('descarta el último día si viene cortado y falla si no hay datos', () => {
    const pts = [0, 6, 12, 18, 24].map((h) => ({ h, t: 10, r6: 0 }))
    expect(metADias(met(pts)).time).toEqual(['2026-12-10'])
    expect(() => metADias({ properties: { timeseries: [] } })).toThrow()
  })
})
