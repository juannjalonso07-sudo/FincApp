-- =====================================================================================
-- Roles nuevos: Ingeniero agrónomo y Agrimensor (pedido de Juan, 11/12/2026)
-- -------------------------------------------------------------------------------------
-- Solo suma los valores al tipo public.org_role. Va en un archivo aparte porque Postgres no deja
-- usar un valor nuevo de un enum en la misma transacción en que se agrega. Qué puede hacer cada
-- rol se define en la migración siguiente (permisos por rol).
-- No cambia datos, funciones, policies ni permisos. Volver a correrla no hace nada.
-- Ojo: un valor de enum no se puede sacar después sin rehacer el tipo.
-- =====================================================================================
alter type public.org_role add value if not exists 'agronomo';
alter type public.org_role add value if not exists 'agrimensor';
