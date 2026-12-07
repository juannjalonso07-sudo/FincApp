-- =====================================================================================
-- Permisos de service_role para las Edge Functions (hallazgo extra, no estaba en el reporte)
-- -------------------------------------------------------------------------------------
-- En este proyecto las tablas creadas por `postgres` no le dan permisos de lectura/escritura
-- a `service_role` por defecto, y apply_subscription quedó sin EXECUTE para nadie.
-- Cuando se publiquen las Edge Functions fallarían con "permission denied":
--   · mp-checkout   → inserta en subscriptions
--   · mp-webhook / mp-baja → llaman apply_subscription
--   · cuenta-borrar → lee y borra memberships, subscriptions, organizations, consents
--   · precios-mcba  → carga regional_prices
-- service_role es la clave secreta del servidor (nunca va en la app); esto no cambia nada
-- para los usuarios ni para anon/authenticated.
-- =====================================================================================
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function public.apply_subscription(text, text, timestamptz), public.purge_op_log() to service_role;
