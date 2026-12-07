-- =====================================================================================
-- Piche, el asistente de IA: contador de consultas por empresa y por mes
-- -------------------------------------------------------------------------------------
-- Cada consulta a Piche cuesta plata (API de Anthropic). Para que nadie dispare la cuenta,
-- cada empresa tiene un tope por mes:
--   · plan Gratis → 5 consultas
--   · plan Pro    → 300 consultas
-- (el mismo número está en src/plans/plans.ts para mostrarlo en la app).
--
-- · piche_uso: una fila por empresa y mes con la cantidad de consultas. Sin policies a
--   propósito (como op_log): nadie la lee ni la escribe directo, solo por estas funciones.
-- · piche_consumir(org): la llama la Edge Function "piche" con la sesión del usuario ANTES de
--   preguntarle a la IA. Si el usuario no es miembro de la empresa, falla. Si la empresa ya
--   llegó al tope, devuelve ok=false y no suma. Es atómica: dos consultas al mismo tiempo no
--   pueden pasarse del tope.
-- · piche_estado(org): cuántas lleva y cuál es el tope, para mostrarlo en la pantalla.
-- · piche_devolver(org): solo la clave del servidor (service_role). Si la IA falló y el
--   usuario no recibió respuesta, se le devuelve la consulta.
--
-- No toca records, sync_push, sync_pull, invitaciones ni ninguna tabla existente.
-- Al borrar una empresa (cuenta-borrar) sus filas se borran solas (on delete cascade).
-- El mes se cuenta con la hora de Argentina.
-- =====================================================================================

create table if not exists public.piche_uso (
  org_id    uuid    not null references public.organizations(id) on delete cascade,
  mes       date    not null,                                  -- primer día del mes
  consultas integer not null default 0 check (consultas >= 0),
  primary key (org_id, mes)
);
alter table public.piche_uso enable row level security;
revoke all on public.piche_uso from public, anon, authenticated;
grant select, insert, update, delete on public.piche_uso to service_role;

create or replace function public.piche_limite(p_org uuid) returns integer
language sql stable security definer set search_path = '' as
$$ select case when private.org_is_pro(p_org) then 300 else 5 end $$;

create or replace function public.piche_mes() returns date
language sql stable set search_path = '' as
$$ select date_trunc('month', pg_catalog.now() at time zone 'America/Argentina/Buenos_Aires')::date $$;

create or replace function public.piche_consumir(p_org uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_limite integer;
  v_usadas integer;
begin
  if public.auth_uid() is null or not private.is_member(p_org) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  v_limite := public.piche_limite(p_org);
  insert into public.piche_uso as u (org_id, mes, consultas) values (p_org, public.piche_mes(), 1)
  on conflict (org_id, mes) do update set consultas = u.consultas + 1 where u.consultas < v_limite
  returning u.consultas into v_usadas;
  if v_usadas is null then
    return jsonb_build_object('ok', false, 'usadas', v_limite, 'limite', v_limite);
  end if;
  return jsonb_build_object('ok', true, 'usadas', v_usadas, 'limite', v_limite);
end $$;

create or replace function public.piche_estado(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.auth_uid() is null or not private.is_member(p_org) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'usadas', coalesce((select consultas from public.piche_uso where org_id = p_org and mes = public.piche_mes()), 0),
    'limite', public.piche_limite(p_org));
end $$;

create or replace function public.piche_devolver(p_org uuid) returns void
language sql volatile security definer set search_path = '' as
$$ update public.piche_uso set consultas = consultas - 1 where org_id = p_org and mes = public.piche_mes() and consultas > 0 $$;

revoke all on function public.piche_limite(uuid), public.piche_mes(), public.piche_consumir(uuid),
  public.piche_estado(uuid), public.piche_devolver(uuid) from public, anon, authenticated;
grant execute on function public.piche_consumir(uuid), public.piche_estado(uuid) to authenticated;
grant execute on function public.piche_devolver(uuid) to service_role;
