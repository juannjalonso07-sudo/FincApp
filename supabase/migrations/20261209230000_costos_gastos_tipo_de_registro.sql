-- =====================================================================================
-- Costos por cuadro: un tipo de registro nuevo en el catálogo entity_types
-- -------------------------------------------------------------------------------------
-- La app guarda todo en la tabla genérica `records`, y sync_push solo acepta los tipos que
-- figuran en `entity_types` (cualquier otro se rechaza como `invalid_op`). Se agrega:
--   gasto: gastos cargados a mano (fecha, finca, cuadros, rubro, descripción, monto, moneda).
-- No es owner_only: el Encargado también carga gastos (gasoil, jornales…), igual que las curas.
-- No cambia funciones, policies ni permisos; no toca datos existentes.
-- Volver a correrla no hace nada (on conflict do nothing).
-- =====================================================================================
insert into public.entity_types (name, owner_only, manager_fields) values
  ('gasto', false, null)
on conflict (name) do nothing;
