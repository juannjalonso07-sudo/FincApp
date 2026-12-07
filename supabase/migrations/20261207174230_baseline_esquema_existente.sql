-- =====================================================================================
-- FincApp · BASELINE del esquema (estado real de producción al 7/12/2026)
-- -------------------------------------------------------------------------------------
-- Hasta hoy el esquema se armó corriendo a mano 0001…0004 en el SQL Editor, por eso
-- la base no tenía historial de migraciones. Esta migración es el punto de partida:
-- de acá en adelante cada cambio queda registrado encima de ella.
--
-- Es IDEMPOTENTE y solo CREA LO QUE FALTA:
--   · En producción no cambia nada: todo ya existe. Se verifica comparando una huella del
--     catálogo (tablas, funciones, policies y permisos) antes y después de correrla.
--   · En una base vacía (copia local, staging, tests) arma el esquema completo.
-- No trae datos de clientes; solo el catálogo fijo `entity_types`.
-- Las funciones auxiliares quedan como estaban (en `public`); las mueve la migración
-- siguiente, `seguridad_funciones_schema_private`.
-- =====================================================================================

-- ---------- tipos ----------
do $$ begin
  if to_regtype('public.org_role') is null then
    create type public.org_role as enum ('owner', 'manager');          -- Dueño / Encargado
  end if;
  if to_regtype('public.plan_tier') is null then
    create type public.plan_tier as enum ('free', 'pro');
  end if;
end $$;

-- ---------- tablas ----------
create table if not exists public.organizations (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(name) between 2 and 120),
  plan            public.plan_tier not null default 'free',
  plan_expires_at timestamptz,
  created_by      uuid not null,
  created_at      timestamptz not null default now()
);

create table if not exists public.memberships (
  org_id     uuid not null references public.organizations(id) on delete cascade,
  user_id    uuid not null,
  role       public.org_role not null,
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index if not exists memberships_user_idx on public.memberships (user_id);

create table if not exists public.invites (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  email       text not null,
  role        public.org_role not null default 'manager',
  token       text not null unique default encode(sha256((gen_random_uuid()::text || gen_random_uuid()::text)::bytea), 'hex'),
  expires_at  timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_by  uuid not null
);

create sequence if not exists public.records_seq;
create table if not exists public.records (
  org_id  uuid    not null references public.organizations(id) on delete cascade,
  id      uuid    not null,
  entity  text    not null,
  fields  jsonb   not null default '{}'::jsonb,
  clocks  jsonb   not null default '{}'::jsonb,
  deleted boolean not null default false,
  seq     bigint  not null default nextval('public.records_seq'),
  primary key (org_id, id)
);
create index if not exists records_pull_idx   on public.records (org_id, seq);
create index if not exists records_entity_idx on public.records (org_id, entity) where not deleted;

create table if not exists public.op_log (
  org_id     uuid not null references public.organizations(id) on delete cascade,
  op_id      text not null,
  applied_at timestamptz not null default now(),
  primary key (org_id, op_id)
);

create table if not exists public.regional_prices (
  id       uuid primary key default gen_random_uuid(),
  region   text not null,
  esp      text not null,
  dest     text not null,
  price    numeric(14,2) not null check (price >= 0),
  currency text not null default 'ARS' check (currency in ('ARS','USD')),
  week     date not null,
  source   text
);
alter table public.regional_prices add column if not exists kind text not null default 'mayorista' check (kind in ('mayorista','productor','exportacion'));
alter table public.regional_prices add column if not exists prev_price numeric(14,2);
alter table public.regional_prices add column if not exists url text;
create index if not exists regional_prices_idx on public.regional_prices (region, esp, week desc);
create unique index if not exists regional_prices_uq on public.regional_prices (region, esp, dest, week, coalesce(source, ''));

create table if not exists public.entity_types (
  name       text primary key,
  owner_only boolean not null default false
);
alter table public.entity_types add column if not exists manager_fields text[];
insert into public.entity_types (name, owner_only, manager_fields) values
  ('finca', true, '{}'), ('cuadro', true, '{estado,var,nota}'),
  ('curacion', false, null), ('cosecha', false, null), ('bin', false, null), ('riego', false, null),
  ('riegocfg', false, null), ('turno', false, null), ('tarea', false, null), ('punto', false, null),
  ('precio', false, null), ('variedad', false, null), ('producto', false, null), ('cuadrilla', false, null),
  ('usuario_pref', false, null), ('entrega', false, null)
on conflict (name) do nothing;

create table if not exists public.subscriptions (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  provider     text not null default 'mercadopago',
  provider_id  text unique,
  status       text not null default 'pending' check (status in ('pending','authorized','paused','cancelled')),
  payer_email  text,
  amount       numeric(14,2),
  currency     text not null default 'ARS',
  next_payment timestamptz,
  created_by   uuid not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists subscriptions_org on public.subscriptions (org_id);

create table if not exists public.consents (
  user_id     uuid not null,
  doc         text not null check (doc in ('terminos','privacidad','transferencia')),
  version     text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, doc, version)
);

-- ---------- funciones ----------
-- Cuerpos idénticos a los de producción. Se crean solo si no existen (las auxiliares, tampoco si ya está el schema private).
do $baseline$ begin

if to_regprocedure('public.auth_uid()') is null then
create function public.auth_uid() returns uuid language sql stable as
$f$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                   (nullif(current_setting('request.jwt.claims', true), '')::jsonb)->>'sub')::uuid $f$;
end if;

if to_regprocedure('public.auth_email()') is null then
create function public.auth_email() returns text language sql stable as
$f$ select lower((nullif(current_setting('request.jwt.claims', true), '')::jsonb)->>'email') $f$;
end if;

if to_regprocedure('public.is_member(uuid)') is null and to_regnamespace('private') is null then
create function public.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as
$f$ select exists (select 1 from memberships where org_id = p_org and user_id = auth_uid()) $f$;
end if;

if to_regprocedure('public.role_in(uuid)') is null and to_regnamespace('private') is null then
create function public.role_in(p_org uuid) returns org_role
language sql stable security definer set search_path = public as
$f$ select role from memberships where org_id = p_org and user_id = auth_uid() $f$;
end if;

if to_regprocedure('public.org_is_pro(uuid)') is null and to_regnamespace('private') is null then
create function public.org_is_pro(p_org uuid) returns boolean
language sql stable security definer set search_path = public as
$f$ select exists (select 1 from organizations o where o.id = p_org and o.plan = 'pro'
                   and (o.plan_expires_at is null or o.plan_expires_at > now())) $f$;
end if;

if to_regprocedure('public.user_has_pro()') is null and to_regnamespace('private') is null then
create function public.user_has_pro() returns boolean
language sql stable security definer set search_path = public as
$f$ select exists (select 1 from memberships m join organizations o on o.id = m.org_id
                   where m.user_id = auth_uid() and o.plan = 'pro'
                     and (o.plan_expires_at is null or o.plan_expires_at > now())) $f$;
end if;

if to_regprocedure('public.create_org(text)') is null then
create function public.create_org(p_name text) returns uuid
language plpgsql security definer set search_path = public as $f$
declare v uuid; begin
  if auth_uid() is null then raise exception 'no_auth' using errcode = '28000'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 or length(p_name) > 120 then raise exception 'bad_name'; end if;
  if exists (select 1 from memberships m join organizations o on o.id = m.org_id
             where m.user_id = auth_uid() and m.role = 'owner' and not org_is_pro(o.id)) then
    raise exception 'plan_limit_orgs' using errcode = 'P0001';
  end if;
  insert into organizations(name, created_by) values (trim(p_name), auth_uid()) returning id into v;
  insert into memberships(org_id, user_id, role) values (v, auth_uid(), 'owner');
  return v;
end $f$;
end if;

if to_regprocedure('public.create_invite(uuid,text,public.org_role)') is null then
create function public.create_invite(p_org uuid, p_email text, p_role org_role default 'manager') returns text
language plpgsql security definer set search_path = public as $f$
declare t text; begin
  if role_in(p_org) is distinct from 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into invites(org_id, email, role, created_by) values (p_org, lower(trim(p_email)), p_role, auth_uid()) returning token into t;
  return t;
end $f$;
end if;

if to_regprocedure('public.accept_invite(text)') is null then
create function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = public as $f$
declare i invites; begin
  if auth_uid() is null then raise exception 'no_auth' using errcode = '28000'; end if;
  select * into i from invites where token = p_token and accepted_at is null and expires_at > now() for update;
  if not found or i.email is distinct from auth_email() then raise exception 'invite_invalid'; end if;   -- la invitación solo sirve para el correo invitado
  insert into memberships(org_id, user_id, role) values (i.org_id, auth_uid(), i.role) on conflict do nothing;
  update invites set accepted_at = now() where id = i.id;
  return i.org_id;
end $f$;
end if;

if to_regprocedure('public.sync_push(uuid,jsonb)') is null then
create function public.sync_push(p_org uuid, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare
  o jsonb; k text; v jsonb; r records; rl org_role; ent text; hlc text; et entity_types; d jsonb;
  applied jsonb := '[]'; rejected jsonb := '[]'; exists_rec boolean; fincas int; revive boolean;
  max_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint + 5 * 60 * 1000;
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  rl := role_in(p_org);
  if rl is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 200 then raise exception 'bad_batch'; end if;
  perform pg_advisory_xact_lock(hashtextextended('sync:' || p_org::text, 0));

  for o in select * from jsonb_array_elements(p_ops) loop
    if jsonb_typeof(o) <> 'object' then rejected := rejected || jsonb_build_object('op', null, 'reason', 'invalid_op'); continue; end if;
    ent := o->>'entity'; hlc := o->>'hlc'; d := o->'del';
    select * into et from entity_types where name = ent;
    if (o->>'op') is null or length(o->>'op') > 200 or coalesce(o->>'id', '') !~ uuid_re or et.name is null
       or (d is not null and jsonb_typeof(d) <> 'boolean')
       or (o ? 'set' and jsonb_typeof(o->'set') <> 'object') then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'invalid_op'); continue; end if;
    if coalesce(hlc, '') !~ '^\d{13}-\d{5}-[A-Za-z0-9_-]{1,40}$' or left(hlc, 13)::bigint > max_ms then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'bad_clock'); continue; end if;
    if length(o::text) > 65536 then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'too_large'); continue; end if;
    if exists (select 1 from op_log where org_id = p_org and op_id = o->>'op') then
      applied := applied || to_jsonb(o->>'op'); continue; end if;
    if rl = 'manager' and et.owner_only and d is not null then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'role_forbidden'); continue; end if;

    if rl = 'manager' and et.owner_only and o ? 'set' and exists (
         select 1 from jsonb_object_keys(o->'set') as fk(name) where not (fk.name = any(coalesce(et.manager_fields, '{}')))) then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'role_forbidden'); continue; end if;

    select * into r from records where org_id = p_org and id = (o->>'id')::uuid for update;
    exists_rec := found;
    if exists_rec and r.entity <> ent then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'entity_mismatch'); continue; end if;
    if not exists_rec and rl = 'manager' and et.owner_only then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'role_forbidden'); continue; end if;
    -- Límite del plan Gratis: aplica al crear y también al desborrar.
    revive := exists_rec and r.deleted and d = 'false'::jsonb and coalesce(r.clocks->>'_del', '') < hlc;
    if ent = 'finca' and (not exists_rec or revive) and not org_is_pro(p_org) then
      select count(*) into fincas from records where org_id = p_org and entity = 'finca' and not deleted;
      if fincas >= 1 then
        rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'plan_limit_fincas'); continue; end if;
    end if;
    if not exists_rec then
      insert into records(org_id, id, entity) values (p_org, (o->>'id')::uuid, ent) returning * into r;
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
    update records set fields = r.fields, clocks = r.clocks, deleted = r.deleted, seq = nextval('records_seq')
      where org_id = p_org and id = r.id;
    insert into op_log(org_id, op_id) values (p_org, o->>'op') on conflict do nothing;
    applied := applied || to_jsonb(o->>'op');
  end loop;
  return jsonb_build_object('applied', applied, 'rejected', rejected);
end $f$;
end if;

if to_regprocedure('public.sync_pull(uuid,bigint,integer)') is null then
create function public.sync_pull(p_org uuid, p_since bigint, p_limit int default 500) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare rows jsonb; mx bigint; cnt int; begin
  if not is_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  p_limit := least(greatest(p_limit, 1), 1000);
  select coalesce(jsonb_agg(x order by x.seq), '[]'), coalesce(max(x.seq), p_since), count(*)
    into rows, mx, cnt
    from (select id, entity, fields, clocks, deleted, seq from records
           where org_id = p_org and seq > p_since order by seq limit p_limit) x;
  return jsonb_build_object('records', rows, 'cursor', mx, 'more', cnt = p_limit);
end $f$;
end if;

if to_regprocedure('public.apply_subscription(text,text,timestamptz)') is null then
create function public.apply_subscription(p_provider_id text, p_status text, p_next timestamptz) returns void language plpgsql security definer set search_path = public as $f$
declare s subscriptions; begin
  update subscriptions set status = p_status, next_payment = p_next, updated_at = now() where provider_id = p_provider_id returning * into s;
  if not found then raise exception 'unknown_subscription'; end if;
  if p_status = 'authorized' then
    -- Pro hasta el próximo cobro + 5 días de gracia (si no se cobra, vuelve solo a Gratis).
    update organizations set plan = 'pro', plan_expires_at = coalesce(p_next, now() + interval '31 days') + interval '5 days' where id = s.org_id;
  elsif p_status in ('cancelled', 'paused') then
    -- Conserva Pro hasta el final del período ya pagado; después vence solo.
    update organizations set plan_expires_at = least(coalesce(plan_expires_at, now()), coalesce(p_next, now())) where id = s.org_id and plan = 'pro';
  end if;
end $f$;
end if;

if to_regprocedure('public.purge_op_log()') is null then
create function public.purge_op_log() returns int language sql security definer set search_path = public as
$f$ with d as (delete from op_log where applied_at < now() - interval '120 days' returning 1) select count(*)::int from d $f$;
end if;

end $baseline$;


-- ---------- Row Level Security ----------
alter table public.organizations   enable row level security;
alter table public.memberships     enable row level security;
alter table public.invites         enable row level security;
alter table public.records         enable row level security;
alter table public.op_log          enable row level security;
alter table public.regional_prices enable row level security;
alter table public.entity_types    enable row level security;
alter table public.subscriptions   enable row level security;
alter table public.consents        enable row level security;

-- Policies: se crean solo si faltan (en producción ya existen todas).
do $baseline$
declare h text := case when to_regnamespace('private') is null then '' else 'private.' end;  -- dónde están las auxiliares
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'organizations' and policyname = 'org_select') then
    execute format('create policy org_select on public.organizations for select using (%sis_member(id))', h); end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'organizations' and policyname = 'org_rename') then
    execute format('create policy org_rename on public.organizations for update using (%1$srole_in(id) = ''owner'') with check (%1$srole_in(id) = ''owner'')', h); end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'memberships' and policyname = 'mem_select') then
    execute format('create policy mem_select on public.memberships for select using (%sis_member(org_id))', h); end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'memberships' and policyname = 'mem_delete') then
    execute format('create policy mem_delete on public.memberships for delete using (%srole_in(org_id) = ''owner'' and user_id <> public.auth_uid())', h); end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'invites' and policyname = 'inv_select') then
    execute format('create policy inv_select on public.invites for select using (%srole_in(org_id) = ''owner'')', h); end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'records' and policyname = 'rec_select') then
    execute format('create policy rec_select on public.records for select using (%sis_member(org_id))', h); end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'regional_prices' and policyname = 'price_select') then
    execute format('create policy price_select on public.regional_prices for select using (%suser_has_pro())', h); end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'entity_types' and policyname = 'et_select') then
    create policy et_select on public.entity_types for select using (true); end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'subscriptions' and policyname = 'subs_select') then
    execute format('create policy subs_select on public.subscriptions for select using (%srole_in(org_id) = ''owner'')', h); end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'consents' and policyname = 'consents_own') then
    create policy consents_own on public.consents for select using (user_id = public.auth_uid()); end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'consents' and policyname = 'consents_ins') then
    create policy consents_ins on public.consents for insert with check (user_id = public.auth_uid()); end if;
  -- op_log: sin policies a propósito (solo se usa desde sync_push).
end $baseline$;

-- ---------- privilegios (los mismos que hoy tiene producción) ----------
revoke all on public.organizations, public.memberships, public.invites, public.records, public.op_log, public.regional_prices
  from anon, authenticated;
revoke all on sequence public.records_seq from anon, authenticated;
grant usage on schema public to authenticated;
grant select on public.organizations, public.memberships, public.invites, public.records, public.regional_prices,
                public.entity_types, public.subscriptions to authenticated;
grant select, insert on public.consents to authenticated;
grant update (name) on public.organizations to authenticated;
grant delete on public.memberships to authenticated;

revoke all on function public.sync_push(uuid, jsonb), public.sync_pull(uuid, bigint, integer), public.create_org(text),
                       public.create_invite(uuid, text, public.org_role), public.accept_invite(text) from public, anon;
grant execute on function public.sync_push(uuid, jsonb), public.sync_pull(uuid, bigint, integer), public.create_org(text),
                          public.create_invite(uuid, text, public.org_role), public.accept_invite(text) to authenticated;
revoke all on function public.apply_subscription(text, text, timestamptz), public.purge_op_log() from public, anon, authenticated;
