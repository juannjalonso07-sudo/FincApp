-- Planes abiertos por ahora (11/12/2026, pedido de Juan).
-- Mientras la gente prueba la app, todas las empresas tienen lo del Pro: fincas y empresas sin límite
-- y la pizarra de precios regionales. NO se borra nada del cobro (Mercado Pago, plan, vencimientos):
-- queda todo como estaba, solo que el chequeo del plan da "Pro" mientras la llave esté prendida.
-- Piche (asistente de IA) queda afuera: sigue con 5 consultas por mes en Gratis y 300 en Pro pagado.
--
-- Para volver a cobrar (y que vuelvan los límites):  update private.ajustes set planes_abiertos = false;
-- (y en la app, PLANES_ABIERTOS = false en src/plans/plans.ts).

create table if not exists private.ajustes (
  id boolean primary key default true check (id),          -- una sola fila
  planes_abiertos boolean not null default true
);
insert into private.ajustes (id) values (true) on conflict (id) do nothing;
revoke all on table private.ajustes from public, anon, authenticated;

create or replace function private.planes_abiertos() returns boolean
language sql stable security invoker set search_path = '' as
$$ select coalesce((select planes_abiertos from private.ajustes where id), false) $$;

-- El plan Pro pagado de verdad (lo que antes era org_is_pro). Lo usa Piche.
create or replace function private.org_pago_pro(p_org uuid) returns boolean
language sql stable security invoker set search_path = '' as
$$ select exists (select 1 from public.organizations o where o.id = p_org and o.plan = 'pro'
                   and (o.plan_expires_at is null or o.plan_expires_at > now())) $$;

-- Fincas (sync_push) y empresas (create_org): Pro pagado o planes abiertos.
create or replace function private.org_is_pro(p_org uuid) returns boolean
language sql stable security invoker set search_path = '' as
$$ select private.planes_abiertos() or private.org_pago_pro(p_org) $$;

-- Pizarra de precios regionales (policy price_select): igual.
create or replace function private.user_has_pro() returns boolean
language sql stable security definer set search_path = '' as
$$ select private.planes_abiertos() or exists (select 1 from public.memberships m join public.organizations o on o.id = m.org_id
                   where m.user_id = public.auth_uid() and o.plan = 'pro'
                     and (o.plan_expires_at is null or o.plan_expires_at > now())) $$;

-- Piche no se abre: el tope sale del plan pagado.
create or replace function public.piche_limite(p_org uuid) returns integer
language sql stable security definer set search_path = '' as
$$ select case when private.org_pago_pro(p_org) then 300 else 5 end $$;

revoke all on function private.planes_abiertos(), private.org_pago_pro(uuid) from public, anon, authenticated;
