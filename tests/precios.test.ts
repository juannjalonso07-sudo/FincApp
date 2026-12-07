import { describe, it, expect } from 'vitest'
import { makeDb } from './pg-harness'

/** Lo mismo que hace PostgREST con upsert(..., { onConflict: 'region,esp,dest,week,source' }) desde precios-mcba. */
const cargaMcba = (precio: number) => `insert into public.regional_prices (region, esp, dest, price, prev_price, currency, week, source, kind, url)
  values ('Mercado Central (Bs. As.)', 'durazno', 'mercado_interno', ${precio}, 400, 'ARS', '2026-12-01', 'MCBA · Monitoreo Federal', 'mayorista', 'https://example.test/informe.pdf')
  on conflict (region, esp, dest, week, source) do update set price = excluded.price, prev_price = excluded.prev_price, url = excluded.url`

describe('precios regionales: carga de precios-mcba', () => {
  it('cargar el mismo informe dos veces con la clave del servidor actualiza el precio, sin fallar ni duplicar', async () => {
    const db = await makeDb()
    await db.transaction(async (tx) => {
      await tx.exec('set local role service_role')
      await tx.exec(cargaMcba(450))
      await tx.exec(cargaMcba(470))
    })
    const r = await db.query<{ n: number; price: string }>(`select count(*)::int as n, max(price)::text as price from public.regional_prices`)
    expect(r.rows[0]).toEqual({ n: 1, price: '470.00' })
  })

  it('dos precios sin fuente para la misma región, especie, destino y semana siguen chocando', async () => {
    const db = await makeDb()
    const sinFuente = `insert into public.regional_prices (region, esp, dest, price, week) values ('Mendoza', 'durazno', 'industria', 410, '2026-11-16')`
    await db.exec(sinFuente)
    await expect(db.exec(sinFuente)).rejects.toThrow(/regional_prices_uq/)
  })
})
