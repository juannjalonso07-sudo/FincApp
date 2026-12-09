-- =====================================================================================
-- Fertilización: dos tipos de registro nuevos en el catálogo entity_types
-- -------------------------------------------------------------------------------------
-- La app guarda todo en la tabla genérica `records`, y sync_push solo acepta los tipos que
-- figuran en `entity_types` (cualquier otro se rechaza como `invalid_op`). Se agregan:
--   fertilizacion: cada aplicación de fertilizante (fecha, fincas/cuadros, ítems, método…).
--   fertilizante:  los fertilizantes propios del productor (grado N-P₂O₅-K₂O, dosis, foto).
-- Ninguno es owner_only: el Encargado los carga, corrige y anula, igual que las curas.
-- No cambia funciones, policies ni permisos; no toca datos existentes.
-- Volver a correrla no hace nada (on conflict do nothing).
-- =====================================================================================
insert into public.entity_types (name, owner_only, manager_fields) values
  ('fertilizacion', false, null),
  ('fertilizante', false, null)
on conflict (name) do nothing;
