-- =====================================================================================
-- Permisos por rol: qué ve y qué carga el Ingeniero agrónomo y el Agrimensor (pedido de Juan, 11/12/2026)
-- -------------------------------------------------------------------------------------
-- 1. Tipo de registro nuevo `receta`: la orden de cura que firma el agrónomo (productos, dosis,
--    cuadros, motivo, matrícula). owner_only sin manager_fields: el Encargado la ve y aplica la cura
--    (la cura guarda `rec` = id de la receta), pero no la puede cambiar.
-- 2. Tabla public.rol_permisos (rol, tipo de registro): lee, crea, borra y campos que puede escribir
--    (null = todos, '{}' = ninguno). Si un rol nuevo no tiene fila para un tipo, no lo ve ni lo toca.
--    Dueño y Encargado NO usan esta tabla: siguen exactamente con las reglas de antes
--    (owner_only + manager_fields), así que para ellos no cambia nada.
-- 3. sync_push: para los roles nuevos chequea esa tabla (role_forbidden si no puede).
-- 4. sync_pull y leer_registros (Piche): a los roles nuevos solo les mandan los tipos que pueden leer.
--    La plata sigue igual: ninguno de los dos roles nuevos la ve (private.ve_plata no cambia).
-- Qué puede romper: sync_push se reescribe con el mismo cuerpo más los chequeos nuevos (la suite de
-- punta a punta y tests/roles.test.ts lo cubren). Volver a correrla no cambia nada.
-- =====================================================================================

-- ---------- 1. receta ----------
insert into public.entity_types (name, owner_only, manager_fields) values ('receta', true, '{}')
on conflict (name) do nothing;

-- ---------- 2. permisos por rol ----------
create table if not exists public.rol_permisos (
  role   public.org_role not null,
  entity text not null references public.entity_types(name),
  lee    boolean not null default true,
  crea   boolean not null default false,
  borra  boolean not null default false,
  campos text[],
  primary key (role, entity)
);
comment on table public.rol_permisos is
  'Qué puede leer y escribir cada rol nuevo por tipo de registro (campos null = todos). Dueño y Encargado no la usan. Igual que PERMISOS_ROL en src/plans/roles.ts.';
alter table public.rol_permisos enable row level security;
drop policy if exists rol_permisos_select on public.rol_permisos;
create policy rol_permisos_select on public.rol_permisos for select to authenticated using (true);
revoke all on public.rol_permisos from public, anon, authenticated;
grant select on public.rol_permisos to authenticated;
grant select, insert, update, delete on public.rol_permisos to service_role;

insert into public.rol_permisos (role, entity, lee, crea, borra, campos) values
  -- Ingeniero agrónomo: lo técnico de la finca. Firma recetas y curas; no maneja fincas, equipo ni plata.
  ('agronomo', 'finca',         true, false, false, '{}'),
  ('agronomo', 'cuadro',        true, false, false, '{estado,var,nota,cond,pie,viv,dh,dp,dens,hil,tplan}'),
  ('agronomo', 'variedad',      true, true,  true,  null),
  ('agronomo', 'punto',         true, false, false, '{}'),
  ('agronomo', 'receta',        true, true,  true,  null),
  ('agronomo', 'curacion',      true, true,  true,  null),
  ('agronomo', 'producto',      true, true,  true,  null),
  ('agronomo', 'fertilizacion', true, true,  true,  null),
  ('agronomo', 'fertilizante',  true, true,  true,  null),
  ('agronomo', 'monitoreo',     true, true,  true,  null),
  ('agronomo', 'trampa',        true, true,  true,  null),
  ('agronomo', 'riego',         true, true,  true,  null),
  ('agronomo', 'riegocfg',      true, true,  false, null),
  ('agronomo', 'turno',         true, false, false, '{}'),
  ('agronomo', 'tarea',         true, true,  true,  null),
  ('agronomo', 'cosecha',       true, false, false, '{}'),
  ('agronomo', 'bin',           true, false, false, '{}'),
  ('agronomo', 'movstock',      true, false, false, '{}'),
  ('agronomo', 'usuario_pref',  true, true,  true,  null),
  -- Agrimensor: el plano y las superficies. Certifica la medición de cada cuadro (`med`).
  ('agrimensor', 'finca',        true, false, false, '{geo,ha,lug,catastro,rows,cols}'),
  ('agrimensor', 'cuadro',       true, false, false, '{i,j,w,h,forma,ha,han,med}'),
  ('agrimensor', 'punto',        true, true,  true,  null),
  ('agrimensor', 'variedad',     true, false, false, '{}'),
  ('agrimensor', 'usuario_pref', true, true,  true,  null)
on conflict (role, entity) do nothing;

-- Tipos que un rol nuevo NO puede leer (para Dueño y Encargado, ninguno).
create or replace function private.tipos_ocultos(p_org uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select case when coalesce(private.role_in(p_org)::text in ('owner', 'manager'), true) then '{}'::text[]
              else coalesce((select array_agg(e.name) from public.entity_types e
                              where not exists (select 1 from public.rol_permisos p
                                                 where p.role = private.role_in(p_org) and p.entity = e.name and p.lee)), '{}') end
$$;
comment on function private.tipos_ocultos(uuid) is 'Tipos de registro que el usuario no puede leer en la empresa según su rol (rol_permisos). Vacío para Dueño y Encargado.';
revoke all on function private.tipos_ocultos(uuid) from public, anon, authenticated;
grant execute on function private.tipos_ocultos(uuid) to authenticated;

-- ---------- 3. sync_push con permisos por rol ----------
create or replace function public.sync_push(p_org uuid, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb; k text; v jsonb; r public.records; rl public.org_role; pm public.rol_permisos; nuevo_rol boolean; ent text; hlc text; et public.entity_types; d jsonb;
  applied jsonb := '[]'; rejected jsonb := '[]'; exists_rec boolean; fincas int; revive boolean;
  max_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint + 5 * 60 * 1000;
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  rl := private.role_in(p_org);
  if rl is null then raise exception 'forbidden' using errcode = '42501'; end if;
  nuevo_rol := rl::text not in ('owner', 'manager');   -- Dueño y Encargado siguen con las reglas de siempre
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
    -- Roles con permisos por tabla (agrónomo, agrimensor…): sin fila para el tipo, no escribe nada.
    if nuevo_rol then
      select * into pm from public.rol_permisos where role = rl and entity = ent;
      if not found or not pm.lee or (d is not null and not pm.borra)
         or (o ? 'set' and pm.campos is not null and exists (
               select 1 from jsonb_object_keys(o->'set') as fk(name) where not (fk.name = any(pm.campos)))) then
        rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'role_forbidden'); continue; end if;
    end if;
    if rl = 'manager' and et.owner_only and d is not null then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'role_forbidden'); continue; end if;

    if rl = 'manager' and et.owner_only and o ? 'set' and exists (
         select 1 from jsonb_object_keys(o->'set') as fk(name) where not (fk.name = any(coalesce(et.manager_fields, '{}')))) then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'role_forbidden'); continue; end if;

    select * into r from public.records where org_id = p_org and id = (o->>'id')::uuid for update;
    exists_rec := found;
    if exists_rec and r.entity <> ent then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'entity_mismatch'); continue; end if;
    if not exists_rec and nuevo_rol and not pm.crea then
      rejected := rejected || jsonb_build_object('op', o->>'op', 'reason', 'role_forbidden'); continue; end if;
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
revoke all on function public.sync_push(uuid, jsonb) from public, anon;
grant execute on function public.sync_push(uuid, jsonb) to authenticated;

-- ---------- 4. sync_pull y leer_registros: solo los tipos que el rol puede leer ----------
create or replace function public.sync_pull(p_org uuid, p_since bigint, p_limit integer default 500) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare rows jsonb; mx bigint; cnt int; plata boolean; ocultos text[]; begin
  if not private.is_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  plata := private.ve_plata(p_org);
  ocultos := private.tipos_ocultos(p_org);
  p_limit := least(greatest(p_limit, 1), 1000);
  select coalesce(jsonb_agg(x order by x.seq), '[]'), coalesce(max(x.seq), p_since), count(*)
    into rows, mx, cnt
    from (select r.id, r.entity,
                 case when plata then r.fields else private.sin_plata(r.entity, r.fields) end as fields,
                 case when plata then r.clocks else private.sin_plata(r.entity, r.clocks) end as clocks,
                 r.deleted, r.seq
            from public.records r
           where r.org_id = p_org and r.seq > p_since and not (r.entity = any(ocultos)) order by r.seq limit p_limit) x;
  return jsonb_build_object('records', rows, 'cursor', mx, 'more', cnt = p_limit);
end $$;
revoke all on function public.sync_pull(uuid, bigint, integer) from public, anon;
grant execute on function public.sync_pull(uuid, bigint, integer) to authenticated;

create or replace function public.leer_registros(p_org uuid, p_entity text, p_limit integer default 200) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare plata boolean; out jsonb; begin
  if not private.is_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_entity = any(private.tipos_ocultos(p_org)) then return '[]'::jsonb; end if;
  plata := private.ve_plata(p_org);
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'fields', x.fields) order by x.seq desc), '[]') into out
    from (select r.id, r.seq, case when plata then r.fields else private.sin_plata(r.entity, r.fields) end as fields
            from public.records r
           where r.org_id = p_org and r.entity = p_entity and not r.deleted
           order by r.seq desc limit least(greatest(coalesce(p_limit, 200), 1), 500)) x;
  return out;
end $$;
revoke all on function public.leer_registros(uuid, text, integer) from public, anon;
grant execute on function public.leer_registros(uuid, text, integer) to authenticated;
