-- =====================================================================================
-- El Encargado carga gastos y entregas, pero no ve la plata (pedido de Juan, comité agro 360, 10/12/2026)
-- -------------------------------------------------------------------------------------
-- Hasta ahora cualquier miembro bajaba todos los campos de todos los registros (sync_pull y lectura
-- directa de `records` por RLS). Con esto:
--   1. entity_types.campos_plata: qué campos de cada tipo son plata (monto, precio, tarifa…).
--      Igual que CAMPOS_PLATA en src/plans/plans.ts (lo verifica tests/plata.test.ts).
--   2. private.ve_plata(org): hoy, solo el Dueño. Un rol nuevo (p. ej. Contratista) se decide acá.
--   3. sync_pull le saca esos campos (valor y reloj) a quien no ve plata. Pasa a SECURITY DEFINER
--      porque el punto 4 le quita al Encargado la lectura directa; sigue chequeando que sea miembro.
--   4. RLS de `records`: leer la tabla directo (PostgREST) queda solo para quien ve plata.
--   5. public.leer_registros(org, tipo): lo que usa Piche para leer datos, con la misma regla.
-- sync_push NO cambia: el Encargado puede escribir esos campos (carga el monto del gasto), solo no
-- los recibe de vuelta. Los demás campos y registros le llegan igual que antes.
-- Qué puede romper: una Piche vieja (desplegada antes) deja de ver datos cuando pregunta un Encargado
-- (para el Dueño sigue igual) hasta desplegar la nueva, que usa leer_registros.
-- Volver a correrla no cambia nada.
-- =====================================================================================

-- ---------- 1. campos de plata por tipo de registro ----------
alter table public.entity_types add column if not exists campos_plata text[];
comment on column public.entity_types.campos_plata is
  'Campos con plata: sync_pull y leer_registros no se los mandan a quien no puede ver plata (private.ve_plata).';
update public.entity_types e set campos_plata = v.campos
  from (values ('gasto',        array['monto']),
               ('entrega',      array['precio']),
               ('precio',       array['p']),
               ('producto',     array['pr']),
               ('fertilizante', array['pr']),
               ('cuadrilla',    array['tarifa']),
               ('riegocfg',     array['costoM3'])) as v(name, campos)
 where e.name = v.name;

-- ---------- 2. quién ve plata ----------
create or replace function private.ve_plata(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(private.role_in(p_org) = 'owner', false) $$;
comment on function private.ve_plata(uuid) is 'Si el usuario ve montos en la empresa. Hoy solo el Dueño; un rol nuevo se suma acá.';

-- Saca los campos de plata de un objeto (fields o clocks) según el tipo de registro.
create or replace function private.sin_plata(p_entity text, p_obj jsonb) returns jsonb
language sql stable security definer set search_path = '' as
$$ select coalesce(p_obj - coalesce((select e.campos_plata from public.entity_types e where e.name = p_entity), '{}'::text[]), p_obj) $$;

revoke all on function private.ve_plata(uuid), private.sin_plata(text, jsonb) from public, anon, authenticated;
grant execute on function private.ve_plata(uuid), private.sin_plata(text, jsonb) to authenticated;

-- ---------- 3. sync_pull: mismos datos, sin la plata para quien no la ve ----------
create or replace function public.sync_pull(p_org uuid, p_since bigint, p_limit integer default 500) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare rows jsonb; mx bigint; cnt int; plata boolean; begin
  if not private.is_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  plata := private.ve_plata(p_org);
  p_limit := least(greatest(p_limit, 1), 1000);
  select coalesce(jsonb_agg(x order by x.seq), '[]'), coalesce(max(x.seq), p_since), count(*)
    into rows, mx, cnt
    from (select r.id, r.entity,
                 case when plata then r.fields else private.sin_plata(r.entity, r.fields) end as fields,
                 case when plata then r.clocks else private.sin_plata(r.entity, r.clocks) end as clocks,
                 r.deleted, r.seq
            from public.records r
           where r.org_id = p_org and r.seq > p_since order by r.seq limit p_limit) x;
  return jsonb_build_object('records', rows, 'cursor', mx, 'more', cnt = p_limit);
end $$;
revoke all on function public.sync_pull(uuid, bigint, integer) from public, anon;
grant execute on function public.sync_pull(uuid, bigint, integer) to authenticated;

-- ---------- 4. leer `records` directo: solo quien ve plata ----------
drop policy if exists rec_select on public.records;
create policy rec_select on public.records for select using (private.ve_plata(org_id));

-- ---------- 5. lectura para Piche (con la sesión del usuario) ----------
create or replace function public.leer_registros(p_org uuid, p_entity text, p_limit integer default 200) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare plata boolean; out jsonb; begin
  if not private.is_member(p_org) then raise exception 'forbidden' using errcode = '42501'; end if;
  plata := private.ve_plata(p_org);
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'fields', x.fields) order by x.seq desc), '[]') into out
    from (select r.id, r.seq, case when plata then r.fields else private.sin_plata(r.entity, r.fields) end as fields
            from public.records r
           where r.org_id = p_org and r.entity = p_entity and not r.deleted
           order by r.seq desc limit least(greatest(coalesce(p_limit, 200), 1), 500)) x;
  return out;
end $$;
comment on function public.leer_registros(uuid, text, integer) is 'Registros vivos de un tipo, del más nuevo al más viejo, sin la plata para quien no la ve. Lo usa Piche.';
revoke all on function public.leer_registros(uuid, text, integer) from public, anon;
grant execute on function public.leer_registros(uuid, text, integer) to authenticated;
