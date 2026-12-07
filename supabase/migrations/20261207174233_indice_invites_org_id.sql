-- =====================================================================================
-- Rendimiento · prioridad 6 del reporte del 7/12/2026
-- Índice para la FK invites_org_id_fkey: acelera las consultas de invitaciones por empresa
-- (policy inv_select) y el borrado en cascada al eliminar una empresa.
-- records_entity_idx y regional_prices_idx NO se tocan: figuran "sin uso" porque las tablas
-- tienen pocos datos todavía.
-- =====================================================================================
create index if not exists invites_org_id_idx on public.invites (org_id);
