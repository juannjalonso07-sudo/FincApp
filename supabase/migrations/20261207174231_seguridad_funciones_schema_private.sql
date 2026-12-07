-- =====================================================================================
-- Seguridad de funciones · prioridades 1, 2 y 3 del reporte del 7/12/2026
-- -------------------------------------------------------------------------------------
-- 1. Las 4 funciones auxiliares de RLS (is_member, role_in, org_is_pro, user_has_pro) salen
--    de la API: pasan al schema `private`, que la API REST (/rest/v1/rpc) no expone.
--    ALTER FUNCTION … SET SCHEMA conserva el OID, así que las policies que las usan siguen
--    apuntando a la misma función sin tocarlas (Postgres guarda la referencia por OID).
-- 2. Permisos mínimos: se revoca EXECUTE a PUBLIC y anon. `authenticated` conserva EXECUTE en
--    is_member, role_in y user_has_pro porque las policies las evalúan con su rol.
--    org_is_pro solo la llaman otras funciones del servidor: nadie más la ejecuta.
-- 3. search_path = '' y todas las referencias con su schema en las funciones SECURITY DEFINER,
--    y también en auth_uid / auth_email.
-- 4. Pasan a SECURITY INVOKER las que no necesitan privilegios extra:
--    · sync_pull: el usuario ya puede leer `records` de sus empresas por RLS.
--    · org_is_pro: solo se llama desde funciones del servidor.
-- La lógica de negocio NO cambia: sync_push, sync_pull e invitaciones hacen exactamente lo mismo.
-- =====================================================================================

create schema if not exists private;
comment on schema private is 'Funciones internas (RLS y helpers). No exponer en la API: no agregar a "Exposed schemas".';
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;      -- para que sync_pull (invoker) encuentre private.is_member

-- ---------- 1. mover las auxiliares (conserva OID → las policies siguen funcionando) ----------
do $$ begin
  if to_regprocedure('public.is_member(uuid)')  is not null then alter function public.is_member(uuid)  set schema private; end if;
  if to_regprocedure('public.role_in(uuid)')    is not null then alter function public.role_in(uuid)    set schema private; end if;
  if to_regprocedure('public.org_is_pro(uuid)') is not null then alter function public.org_is_pro(uuid) set schema private; end if;
  if to_regprocedure('public.user_has_pro()')   is not null then alter function public.user_has_pro()   set schema private; end if;
end $$;

-- Mismo cuerpo, ahora con search_path vacío y nombres completos.
create or replace function private.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.memberships where org_id = p_org and user_id = public.auth_uid()) $$;

create or replace function private.role_in(p_org uuid) returns public.org_role
language sql stable security definer set search_path = '' as
$$ select role from public.memberships where org_id = p_org and user_id = public.auth_uid() $$;

create or replace function private.org_is_pro(p_org uuid) returns boolean
language sql stable security invoker set search_path = '' as
$$ select exists (select 1 from public.organizations o where o.id = p_org and o.plan = 'pro'
                   and (o.plan_expires_at is null or o.plan_expires_at > now())) $$;

create or replace function private.user_has_pro() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.memberships m join public.organizations o on o.id = m.org_id
                   where m.user_id = public.auth_uid() and o.plan = 'pro'
                     and (o.plan_expires_at is null or o.plan_expires_at > now())) $$;

revoke all on function private.is_member(uuid), private.role_in(uuid), private.org_is_pro(uuid), private.user_has_pro()
  from public, anon, authenticated;
grant execute on function private.is_member(uuid), private.role_in(uuid), private.user_has_pro() to authenticated;

-- ---------- 2. auth_uid / auth_email: search_path fijo ----------
-- Solo usan funciones de pg_catalog (current_setting, lower), que siempre se encuentran.
-- Se mantienen en lugar de auth.uid() porque los tests locales (PGlite) no tienen el schema auth.
alter function public.auth_uid()   set search_path = '';
alter function public.auth_email() set search_path = '';

-- ---------- 3. RPC del cliente: mismos cuerpos, con nombres completos ----------
create or replace function public.sync_push(p_org uuid, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb; k text; v jsonb; r public.records; rl public.org_role; ent text; hlc text; et public.entity_types; d jsonb;
  applied jsonb := '[]'; rejected jsonb := '[]'; exists_rec boolean; fincas int; revive boolean;
  max_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint + 5 * 60 * 1000;
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  rl := private.role_in(p_org);
  if rl is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 200 then raise exception 'bad_batch'; end if;
  perform pg_advisory_xact_lock(hashtextextended('sync:' || p_org::text, 0));

  for o in select * from jsonb_array_elements(p_ops) loop
    if jsonb_typeof(o) <> 'object' then rejected := rejected || jsonb_build_object('op', null, 'reason', 'invalid_op'); continue; end if;
    ent := o->>'entity'; hlc := o->>'hlc'; d := o->'del';
    select * into et from public.entity_types where name = ent;
    if (o->>'op') is null or length(o->>'op') > 200 or coalesce(o->>'id', '') !~ uuid_re or et.name is null
       or (d is not null and jsonb_typeof(d) <> 'boolean')
       or (o ? 'set' and jsonb_typeof(o->'set') <> 'object') then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'invalid_op'); continue; end if;
    if coalesce(hlc, '') !~ '^\d{13}-\d{5}-[A-Za-z0-9_-]{1,40}$' or left(hlc, 13)::bigint > max_ms then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'bad_clock'); continue; end if;
    if length(o::text) > 65536 then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'too_large'); continue; end if;
    if exists (select 1 from public.op_log where org_id = p_org and op_id = o->>'op') then
      applied := applied || to_jsonb(o->>'op'); continue; end if;
    if rl = 'manager' and et.owner_only and d is not null then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'role_forbidden'); continue; end if;

    if rl = 'manager' and et.owner_only and o ? 'set' and exists (
         select 1 from jsonb_object_keys(o->'set') as fk(name) where not (fk.name = any(coalesce(et.manager_fields, '{}')))) then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'role_forbidden'); continue; end if;

    select * into r from public.records where org_id = p_org and id = (o->>'id')::uuid for update;
    exists_rec := found;
    if exists_rec and r.entity <> ent then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'entity_mismatch'); continue; end if;
    if not exists_rec and rl = 'manager' and et.owner_only then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'role_forbidden'); continue; end if;
    -- Límite del plan Gratis: aplica al crear y también al desborrar.
    revive := exists_rec and r.deleted and d = 'false'::jsonb and coalesce(r.clocks->>'_del', '') < hlc;
    if ent = 'finca' and (not exists_rec or revive) and not private.org_is_pro(p_org) then
      select count(*) into fincas from public.records where org_id = p_org and entity = 'finca' and not deleted;
      if fincas >= 1 then
        rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'plan_limit_fincas'); continue; end if;
    end if;
    if not exists_rec then
      insert into public.records(org_id, id, entity) values (p_org, (o->>'id')::uuid, ent) returning * into r;
    end if;

    if o ? 'set' then
      for k, v in select * from jsonb_each(o->'set') loop
        if coalesce(r.clocks->>k, '') < hlc then
          r.fields := jsonb_set(r.fields, array[k], v, true);
          r.clocks := jsonb_set(r.clocks, array[k], to_jsonb(hlc), true);
        end if;
      end loop;
    end if;
    if d is not null and coalesce(r.clocks->>'_del', '') < hlc then
      r.deleted := (d = 'true'::jsonb);
      r.clocks := jsonb_set(r.clocks, array['_del'], to_jsonb(hlc), true);
    end if;
    update public.records set fields = r.fields, clocks = r.clocks, deleted = r.deleted, seq = nextval('public.records_seq')
      where org_id = p_org and id = r.id;
    insert into public.op_log(org_id, op_id) values (p_org, o->>'op') on conflict do nothing;
    applied := applied || to_jsonb(o->>'op');
  end loop;
  return jsonb_build_object('applied', applied, 'rejected', rejected);
end $$;

create or replace function public.sync_pull(p_org uuid, p_since bigint, p_limit integer default 500) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare rows jsonb; mx bigint; cnt int; begin
  if not private.is_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  p_limit := least(greatest(p_limit, 1), 1000);
  select coalesce(jsonb_agg(x order by x.seq), '[]'), coalesce(max(x.seq), p_since), count(*)
    into rows, mx, cnt
    from (select id, entity, fields, clocks, deleted, seq from public.records
           where org_id = p_org and seq > p_since order by seq limit p_limit) x;
  return jsonb_build_object('records', rows, 'cursor', mx, 'more', cnt = p_limit);
end $$;

create or replace function public.create_org(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; begin
  if public.auth_uid() is null then raise exception 'no_auth' using errcode = '28000'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 or length(p_name) > 120 then raise exception 'bad_name'; end if;
  if exists (select 1 from public.memberships m join public.organizations o on o.id = m.org_id
             where m.user_id = public.auth_uid() and m.role = 'owner' and not private.org_is_pro(o.id)) then
    raise exception 'plan_limit_orgs' using errcode = 'P0001';
  end if;
  insert into public.organizations(name, created_by) values (trim(p_name), public.auth_uid()) returning id into v;
  insert into public.memberships(org_id, user_id, role) values (v, public.auth_uid(), 'owner');
  return v;
end $$;

create or replace function public.create_invite(p_org uuid, p_email text, p_role public.org_role default 'manager') returns text
language plpgsql security definer set search_path = '' as $$
declare t text; begin
  if private.role_in(p_org) is distinct from 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.invites(org_id, email, role, created_by) values (p_org, lower(trim(p_email)), p_role, public.auth_uid()) returning token into t;
  return t;
end $$;

create or replace function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i public.invites; begin
  if public.auth_uid() is null then raise exception 'no_auth' using errcode = '28000'; end if;
  select * into i from public.invites where token = p_token and accepted_at is null and expires_at > now() for update;
  if not found or i.email is distinct from public.auth_email() then raise exception 'invite_invalid'; end if;   -- la invitación solo sirve para el correo invitado
  insert into public.memberships(org_id, user_id, role) values (i.org_id, public.auth_uid(), i.role) on conflict do nothing;
  update public.invites set accepted_at = now() where id = i.id;
  return i.org_id;
end $$;

-- Permisos de las RPC (iguales a los de hoy; se repiten para que quede explícito).
revoke all on function public.sync_push(uuid, jsonb), public.sync_pull(uuid, bigint, integer), public.create_org(text),
                       public.create_invite(uuid, text, public.org_role), public.accept_invite(text) from public, anon;
grant execute on function public.sync_push(uuid, jsonb), public.sync_pull(uuid, bigint, integer), public.create_org(text),
                          public.create_invite(uuid, text, public.org_role), public.accept_invite(text) to authenticated;
