-- =====================================================================================
-- Stock de insumos: un tipo de registro nuevo en el catálogo entity_types
-- -------------------------------------------------------------------------------------
-- La app guarda todo en la tabla genérica `records`, y sync_push solo acepta los tipos que
-- figuran en `entity_types` (cualquier otro se rechaza como `invalid_op`). Se agrega:
--   movstock: movimientos del galpón (compras con lote y vencimiento, y ajustes al contar).
--   Las salidas no se guardan: se calculan con las curas y fertilizaciones.
-- No es owner_only: el Encargado también recibe la mercadería y cuenta lo que hay.
-- No guarda precios (la plata del insumo sigue en producto.pr / fertilizante.pr).
-- No cambia funciones, policies ni permisos; no toca datos existentes.
-- Volver a correrla no hace nada (on conflict do nothing).
-- =====================================================================================
insert into public.entity_types (name, owner_only, manager_fields) values
  ('movstock', false, null)
on conflict (name) do nothing;
