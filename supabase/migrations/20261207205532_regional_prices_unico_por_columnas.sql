-- =====================================================================================
-- precios-mcba: la carga de precios regionales fallaba siempre
-- -------------------------------------------------------------------------------------
-- La Edge Function precios-mcba guarda con
--   upsert(..., { onConflict: 'region,esp,dest,week,source' })
-- y PostgREST lo traduce a ON CONFLICT (region, esp, dest, week, source). Postgres solo acepta
-- ese ON CONFLICT si hay un índice único sobre exactamente esas columnas. El que había,
-- regional_prices_uq, usa coalesce(source, '') y no cuenta, así que cada carga terminaba en
--   "there is no unique or exclusion constraint matching the ON CONFLICT specification".
--
-- Se reemplaza por un índice único sobre las mismas columnas, con NULLS NOT DISTINCT para que
-- dos precios sin fuente de la misma región, especie, destino y semana sigan chocando.
-- Única diferencia con el anterior: una fila con source NULL y otra con source '' ya no chocan
-- (precios-mcba siempre manda la fuente y nadie guarda source vacío).
-- No se toca regional_prices_idx. Al 7/12/2026 la tabla está vacía en producción.
-- =====================================================================================
drop index if exists public.regional_prices_uq;
create unique index regional_prices_uq on public.regional_prices (region, esp, dest, week, source) nulls not distinct;
