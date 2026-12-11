-- =====================================================================================
-- Historial de correcciones de curas y cosechas (auditoría GlobalG.A.P. / BPA)
-- -------------------------------------------------------------------------------------
-- Hoy una cura o una cosecha se pueden corregir (botón Editar) o anular, y queda solo la
-- última versión: no se sabe quién cambió qué ni cuándo. Un auditor lo marca.
--
-- · record_history: una fila por cada cambio que llega a `records` de una curacion o una
--   cosecha: quién (auth_uid del que sincronizó), cuándo (hora del servidor), qué hizo
--   (alta, corrección, anulación, restauración) y, en las correcciones, cada campo que
--   cambió con su valor de antes y el de después.
-- · La escribe SOLO un trigger sobre `records` (función en el schema private). La app no
--   puede insertar, cambiar ni borrar filas: solo leer las de las empresas de las que es
--   miembro (Dueño y Encargado). No se purga.
--
-- Qué NO cambia: sync_push y sync_pull siguen idénticas (el trigger se dispara después del
-- update que ya hacen), entity_types, invitaciones, policies y permisos existentes.
-- Si un cambio llega viejo y no gana en ningún campo, no se registra nada. Los campos de plata
-- (entity_types.campos_plata, migración encargado_sin_ver_plata) no se copian: el Encargado lee el historial.
-- Volver a correrla no cambia nada (if not exists / create or replace / drop policy if exists).
-- Para deshacerla: drop trigger records_historial on public.records;
--                  drop function private.registrar_historial(); drop table public.record_history;
-- =====================================================================================

create table if not exists public.record_history (
  id        uuid        primary key default gen_random_uuid(),
  org_id    uuid        not null references public.organizations(id) on delete cascade,
  record_id uuid        not null,
  entity    text        not null,
  accion    text        not null check (accion in ('alta', 'correccion', 'anulacion', 'restauracion')),
  user_id   uuid,
  at        timestamptz not null default now(),
  cambios   jsonb       not null default '{}'::jsonb
);
comment on table public.record_history is 'Quién cambió qué y cuándo en curas y cosechas. La escribe solo el trigger records_historial; la app solo lee.';
create index if not exists record_history_record_idx on public.record_history (org_id, record_id, at);

alter table public.record_history enable row level security;
revoke all on public.record_history from public, anon, authenticated;
grant select on public.record_history to authenticated;
grant select, insert, update, delete on public.record_history to service_role;   -- como en todas las tablas de public (Edge Functions; cuenta-borrar)
drop policy if exists record_history_select on public.record_history;
create policy record_history_select on public.record_history for select to authenticated
  using (private.is_member(org_id));

create or replace function private.registrar_historial() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cambios jsonb := '{}'::jsonb; k text; accion text;
  plata text[] := coalesce((select e.campos_plata from public.entity_types e where e.name = new.entity), '{}'::text[]);
begin
  accion := case when new.deleted and not old.deleted then 'anulacion'
                 when old.deleted and not new.deleted then 'restauracion'
                 when old.fields = '{}'::jsonb then 'alta'
                 else 'correccion' end;
  if accion = 'correccion' or accion = 'restauracion' then
    for k in select jsonb_object_keys(new.fields) union select jsonb_object_keys(old.fields) loop
      if (old.fields -> k) is distinct from (new.fields -> k) and not (k = any(plata)) then   -- la plata no va al historial: el Encargado lo lee
        cambios := cambios || jsonb_build_object(k, jsonb_build_object('antes', old.fields -> k, 'despues', new.fields -> k));
      end if;
    end loop;
    if accion = 'correccion' and cambios = '{}'::jsonb then return null; end if;   -- llegó un cambio viejo que no ganó
  end if;
  if accion = 'alta' and new.fields = '{}'::jsonb then return null; end if;
  insert into public.record_history (org_id, record_id, entity, accion, user_id, cambios)
  values (new.org_id, new.id, new.entity, accion, public.auth_uid(), cambios);
  return null;
end $$;
revoke all on function private.registrar_historial() from public, anon, authenticated;

create or replace trigger records_historial
  after update on public.records
  for each row when (new.entity in ('curacion', 'cosecha'))
  execute function private.registrar_historial();
