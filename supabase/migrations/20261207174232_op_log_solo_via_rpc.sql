-- =====================================================================================
-- op_log · prioridad 4 del reporte del 7/12/2026
-- Diseño confirmado: el cliente nunca lee op_log (no hay ninguna consulta en la app) y
-- `anon` / `authenticated` no tienen ningún permiso sobre la tabla. Solo la usa sync_push
-- (SECURITY DEFINER) para no aplicar dos veces la misma operación, y purge_op_log la limpia.
-- Por eso se deja con RLS activo y SIN policies (= nadie entra directo), y se documenta.
-- =====================================================================================
comment on table public.op_log is
  'Registro de idempotencia de sync_push: una fila por operación ya aplicada (org_id, op_id). '
  'Acceso SOLO vía las RPC sync_push (escribe/consulta) y purge_op_log (limpieza > 120 días). '
  'RLS activo y sin policies A PROPÓSITO: el cliente no la lee ni escribe directo. No agregar policies ni grants.';
