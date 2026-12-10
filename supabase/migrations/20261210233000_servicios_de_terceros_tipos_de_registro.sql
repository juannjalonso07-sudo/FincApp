-- =====================================================================================
-- Labores de terceros con aprobación (contratistas): dos tipos de registro nuevos en entity_types
-- -------------------------------------------------------------------------------------
-- La app guarda todo en la tabla genérica `records`, y sync_push solo acepta los tipos que
-- figuran en `entity_types` (cualquier otro se rechaza como `invalid_op`). Se agregan:
--   servicio     labor hecha por un tercero (poda, pulverización, raleo, cosecha…): fecha, finca,
--                cuadros, contratista, unidad (ha, hora, jornal, bin), cantidad, tarifa, moneda.
--                No es owner_only: el Encargado la carga y la corrige, igual que un gasto.
--   servicio_ok  aprobación, rechazo y pago de una labor, con quién y cuándo, y una copia de lo
--                aprobado. owner_only y sin manager_fields: el Encargado no la puede crear, editar
--                ni borrar (sync_push lo rechaza como role_forbidden). Así la aprobación la da
--                solo el Dueño también del lado del servidor, sin tocar sync_push.
-- campos_plata (de la migración "encargado sin plata"): sync_pull no le manda la tarifa ni el
-- monto a quien no ve la plata. El Encargado igual puede escribir la tarifa al cargar.
-- No cambia funciones, policies ni permisos; no toca datos existentes.
-- Volver a correrla no hace nada (on conflict do nothing).
-- =====================================================================================
insert into public.entity_types (name, owner_only, manager_fields, campos_plata) values
  ('servicio', false, null, array['tarifa']),
  ('servicio_ok', true, null, array['tarifa', 'monto'])
on conflict (name) do nothing;
