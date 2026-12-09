-- =====================================================================================
-- Equipo de la empresa: nombres para asignar tareas
-- -------------------------------------------------------------------------------------
-- Para asignarle una tarea a alguien del equipo, la app necesita saber quiénes son y cómo
-- se llaman. `memberships` solo tiene el id del usuario; el nombre y el correo están en
-- auth.users, que la app no puede leer (y no debe: ahí está todo lo de la cuenta).
--
-- · org_miembros(org): devuelve, de cada miembro de ESA empresa, su id, rol, nombre
--   (full_name que cargó al registrarse) y correo. Solo la puede llamar alguien que sea
--   miembro de la empresa; si no, falla con not_member. No devuelve nada más de auth.users.
--
-- Solo lectura: no crea tablas, no toca records, sync_push, sync_pull, invitaciones,
-- policies ni datos. Volver a correrla no cambia nada (create or replace).
-- =====================================================================================

create or replace function public.org_miembros(p_org uuid)
returns table (user_id uuid, role public.org_role, nombre text, email text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.auth_uid() is null or not private.is_member(p_org) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  return query
    select m.user_id, m.role,
           nullif(btrim(u.raw_user_meta_data->>'full_name'), '')::text,
           u.email::text
    from public.memberships m
    left join auth.users u on u.id = m.user_id
    where m.org_id = p_org
    order by m.created_at;
end $$;

revoke all on function public.org_miembros(uuid) from public, anon;
grant execute on function public.org_miembros(uuid) to authenticated;
