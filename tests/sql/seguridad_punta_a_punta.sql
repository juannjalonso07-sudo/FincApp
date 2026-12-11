-- =====================================================================================
-- FincApp · Prueba de punta a punta: sincronización, invitaciones y aislamiento entre empresas
-- -------------------------------------------------------------------------------------
-- Datos de prueba: 2 empresas (A y B), 3 usuarios (Dueño A, Encargado A, Dueño B),
-- registros del cuaderno de campo y 2 precios regionales.
-- Simula a cada usuario igual que la API (rol authenticated + claims del JWT).
-- NO DEJA DATOS: termina siempre con un error a propósito ("RESULTADO …") que deshace
-- toda la transacción. Lo único que no se deshace es el contador records_seq (saltea números).
-- Se puede correr en el SQL Editor de Supabase o en los tests locales (PGlite).
-- =====================================================================================
do $prueba$
declare
  u_dueno_a constant uuid := '11111111-1111-4111-8111-111111111111';
  u_enc_a   constant uuid := '22222222-2222-4222-8222-222222222222';
  u_dueno_b constant uuid := '33333333-3333-4333-8333-333333333333';
  finca_a   constant uuid := 'aaaaaaaa-0000-4000-8000-00000000000a';
  cuadro_a  constant uuid := 'aaaaaaaa-0000-4000-8000-00000000000b';
  cura_a    constant uuid := 'aaaaaaaa-0000-4000-8000-00000000000c';
  cura_enc  constant uuid := 'aaaaaaaa-0000-4000-8000-00000000000d';
  finca_a2  constant uuid := 'aaaaaaaa-0000-4000-8000-00000000000e';
  finca_enc constant uuid := 'aaaaaaaa-0000-4000-8000-00000000000f';
  finca_b   constant uuid := 'bbbbbbbb-0000-4000-8000-00000000000a';
  base_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  org_a uuid; org_b uuid; tok text; tok2 text; r jsonb; n int; x text; v uuid;
  res jsonb := '[]'; fallas int;
begin
  -- Los límites del plan Gratis se prueban con los planes cerrados (planes abiertos por ahora: 20261211230000). Se deshace al final.
  if to_regclass('private.ajustes') is not null then update private.ajustes set planes_abiertos = false; end if;
  -- ===== Datos de prueba (cada alta pasa por las mismas RPC que usa la app) =====
  -- Dueño A crea su empresa
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u_dueno_a, 'email', 'dueno.a@fincapp.test', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u_dueno_a::text, true);
  set local role authenticated;
  org_a := public.create_org('Finca Prueba A');
  res := res || jsonb_build_array(jsonb_build_array('Dueño A crea su empresa', org_a is not null, org_a));
  -- invita al Encargado
  tok := public.create_invite(org_a, 'Encargado.A@fincapp.test ', 'manager');
  tok2 := public.create_invite(org_a, 'otra.persona@fincapp.test', 'manager');
  res := res || jsonb_build_array(jsonb_build_array('Dueño A crea invitaciones', tok is not null and tok2 is not null, null));
  -- carga datos (finca, cuadro, curación)
  r := public.sync_push(org_a, jsonb_build_array(
    jsonb_build_object('op', 'op-a1', 'entity', 'finca',    'id', finca_a,  'hlc', base_ms || '-00001-dueno', 'set', jsonb_build_object('nombre', 'La Prueba', 'ha', 12)),
    jsonb_build_object('op', 'op-a2', 'entity', 'cuadro',   'id', cuadro_a, 'hlc', base_ms || '-00002-dueno', 'set', jsonb_build_object('finca', finca_a, 'nombre', 'C1', 'var', 'Red Delicious')),
    jsonb_build_object('op', 'op-a3', 'entity', 'curacion', 'id', cura_a,   'hlc', base_ms || '-00003-dueno', 'set', jsonb_build_object('cuadro', cuadro_a, 'producto', 'Spinosad'))));
  res := res || jsonb_build_array(jsonb_build_array('sync_push del Dueño A: 3 aplicadas', jsonb_array_length(r->'applied') = 3 and jsonb_array_length(r->'rejected') = 0, r));
  -- reenvío del mismo lote (idempotencia)
  r := public.sync_push(org_a, jsonb_build_array(
    jsonb_build_object('op', 'op-a1', 'entity', 'finca', 'id', finca_a, 'hlc', base_ms || '-00001-dueno', 'set', jsonb_build_object('nombre', 'La Prueba', 'ha', 12))));
  res := res || jsonb_build_array(jsonb_build_array('Reenvío de la misma operación: no duplica', r->'applied' = '["op-a1"]'::jsonb, r));
  -- reloj viejo no pisa un valor nuevo (gana el reloj más nuevo por campo)
  r := public.sync_push(org_a, jsonb_build_array(
    jsonb_build_object('op', 'op-a4', 'entity', 'finca', 'id', finca_a, 'hlc', (base_ms - 60000) || '-00000-viejo', 'set', jsonb_build_object('nombre', 'Nombre viejo'))));
  r := public.sync_pull(org_a, 0, 100);
  select f->'fields'->>'nombre' into x from jsonb_array_elements(r->'records') f where f->>'id' = finca_a::text;
  res := res || jsonb_build_array(jsonb_build_array('Un cambio con reloj más viejo no pisa el valor', x = 'La Prueba', x));
  -- plan Gratis: segunda finca rechazada
  r := public.sync_push(org_a, jsonb_build_array(
    jsonb_build_object('op', 'op-a5', 'entity', 'finca', 'id', finca_a2, 'hlc', base_ms || '-00005-dueno', 'set', jsonb_build_object('nombre', 'Segunda'))));
  res := res || jsonb_build_array(jsonb_build_array('Plan Gratis: la segunda finca se rechaza', r->'rejected'->0->>'reason' = 'plan_limit_fincas', r));
  -- pull del Dueño A
  r := public.sync_pull(org_a, 0, 100);
  res := res || jsonb_build_array(jsonb_build_array('sync_pull del Dueño A trae sus 3 registros', jsonb_array_length(r->'records') = 3 and (r->>'more')::boolean = false, jsonb_build_object('n', jsonb_array_length(r->'records'), 'cursor', r->'cursor')));
  r := public.sync_pull(org_a, (r->>'cursor')::bigint, 100);
  res := res || jsonb_build_array(jsonb_build_array('sync_pull desde el último cursor no trae nada', jsonb_array_length(r->'records') = 0, r));
  -- el Dueño no puede pasarse a Pro solo
  begin
    update public.organizations set plan = 'pro' where id = org_a;
    res := res || jsonb_build_array(jsonb_build_array('El Dueño no puede pasarse a Pro', false, 'el update se aplicó'));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('El Dueño no puede pasarse a Pro', sqlstate = '42501', sqlerrm));
  end;
  reset role;

  -- Dueño B crea su empresa (la "ajena")
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u_dueno_b, 'email', 'dueno.b@fincapp.test', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u_dueno_b::text, true);
  set local role authenticated;
  org_b := public.create_org('Empresa Ajena B');
  r := public.sync_push(org_b, jsonb_build_array(
    jsonb_build_object('op', 'op-b1', 'entity', 'finca', 'id', finca_b, 'hlc', base_ms || '-00001-duenob', 'set', jsonb_build_object('nombre', 'Finca de B'))));
  res := res || jsonb_build_array(jsonb_build_array('Dueño B crea empresa y carga su finca', org_b is not null and jsonb_array_length(r->'applied') = 1, r));

  -- ===== Invitaciones =====
  begin
    v := public.accept_invite(tok2);
    res := res || jsonb_build_array(jsonb_build_array('Dueño B no puede usar una invitación para otro correo', false, 'la aceptó'));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('Dueño B no puede usar una invitación para otro correo', sqlerrm = 'invite_invalid', sqlerrm));
  end;
  begin
    tok2 := public.create_invite(org_a, 'intruso@fincapp.test', 'owner');
    res := res || jsonb_build_array(jsonb_build_array('Dueño B no puede invitar en la empresa A', false, 'creó la invitación'));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('Dueño B no puede invitar en la empresa A', sqlerrm = 'forbidden', sqlerrm));
  end;

  -- ===== Aislamiento: Dueño B contra la empresa A =====
  begin
    r := public.sync_pull(org_a, 0, 100);
    res := res || jsonb_build_array(jsonb_build_array('Dueño B NO puede hacer sync_pull de A', false, r));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('Dueño B NO puede hacer sync_pull de A', sqlerrm = 'forbidden', sqlerrm));
  end;
  begin
    r := public.sync_push(org_a, jsonb_build_array(
      jsonb_build_object('op', 'op-x1', 'entity', 'finca', 'id', finca_a, 'hlc', base_ms || '-00009-intruso', 'set', jsonb_build_object('nombre', 'HACKEADA'))));
    res := res || jsonb_build_array(jsonb_build_array('Dueño B NO puede hacer sync_push en A', false, r));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('Dueño B NO puede hacer sync_push en A', sqlerrm = 'forbidden', sqlerrm));
  end;
  select count(*) into n from public.records where org_id = org_a;
  res := res || jsonb_build_array(jsonb_build_array('Dueño B no ve registros de A (RLS)', n = 0, n));
  select count(*) into n from public.organizations;
  res := res || jsonb_build_array(jsonb_build_array('Dueño B solo ve su propia empresa', n = 1, n));
  select count(*) into n from public.memberships where org_id = org_a;
  res := res || jsonb_build_array(jsonb_build_array('Dueño B no ve los miembros de A', n = 0, n));
  select count(*) into n from public.invites where org_id = org_a;
  res := res || jsonb_build_array(jsonb_build_array('Dueño B no ve las invitaciones de A', n = 0, n));
  update public.organizations set name = 'HACKEADA' where id = org_a;
  get diagnostics n = row_count;
  res := res || jsonb_build_array(jsonb_build_array('Dueño B no puede renombrar la empresa A', n = 0, n));
  delete from public.memberships where org_id = org_a;
  get diagnostics n = row_count;
  res := res || jsonb_build_array(jsonb_build_array('Dueño B no puede sacar miembros de A', n = 0, n));
  begin
    insert into public.records(org_id, id, entity) values (org_a, gen_random_uuid(), 'finca');
    res := res || jsonb_build_array(jsonb_build_array('Nadie escribe directo en records', false, 'insert aplicado'));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('Nadie escribe directo en records', sqlstate = '42501', sqlerrm));
  end;
  begin
    select count(*) into n from public.op_log;
    res := res || jsonb_build_array(jsonb_build_array('Nadie lee op_log directo', false, n));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('Nadie lee op_log directo', sqlstate = '42501', sqlerrm));
  end;
  begin
    perform private.org_is_pro(org_a);
    res := res || jsonb_build_array(jsonb_build_array('Un usuario no puede llamar private.org_is_pro', false, 'se ejecutó'));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('Un usuario no puede llamar private.org_is_pro', sqlstate = '42501', sqlerrm));
  end;
  reset role;

  -- ===== Encargado A =====
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u_enc_a, 'email', 'encargado.a@fincapp.test', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u_enc_a::text, true);
  set local role authenticated;
  v := public.accept_invite(tok);
  res := res || jsonb_build_array(jsonb_build_array('El Encargado acepta su invitación', v = org_a, v));
  begin
    v := public.accept_invite(tok);
    res := res || jsonb_build_array(jsonb_build_array('Una invitación no se puede usar dos veces', false, v));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('Una invitación no se puede usar dos veces', sqlerrm = 'invite_invalid', sqlerrm));
  end;
  r := public.sync_pull(org_a, 0, 100);
  res := res || jsonb_build_array(jsonb_build_array('sync_pull del Encargado trae los datos de A', jsonb_array_length(r->'records') = 3, jsonb_array_length(r->'records')));
  r := public.sync_push(org_a, jsonb_build_array(
    jsonb_build_object('op', 'op-e1', 'entity', 'curacion', 'id', cura_enc, 'hlc', base_ms || '-00011-enc', 'set', jsonb_build_object('cuadro', cuadro_a, 'producto', 'Cobre')),
    jsonb_build_object('op', 'op-e2', 'entity', 'cuadro', 'id', cuadro_a, 'hlc', base_ms || '-00012-enc', 'set', jsonb_build_object('var', 'Gala')),
    jsonb_build_object('op', 'op-e3', 'entity', 'cuadro', 'id', cuadro_a, 'hlc', base_ms || '-00013-enc', 'set', jsonb_build_object('nombre', 'Otro nombre')),
    jsonb_build_object('op', 'op-e4', 'entity', 'finca', 'id', finca_enc, 'hlc', base_ms || '-00014-enc', 'set', jsonb_build_object('nombre', 'Finca del encargado')),
    jsonb_build_object('op', 'op-e5', 'entity', 'finca', 'id', finca_a, 'hlc', base_ms || '-00015-enc', 'del', true)));
  res := res || jsonb_build_array(jsonb_build_array('Encargado: carga curación y cambia variedad (2 aplicadas)', r->'applied' = '["op-e1","op-e2"]'::jsonb, r->'applied'));
  res := res || jsonb_build_array(jsonb_build_array('Encargado: no renombra cuadros, no crea ni borra fincas (3 rechazadas)',
    (select count(*) from jsonb_array_elements(r->'rejected') e where e->>'reason' = 'role_forbidden') = 3, r->'rejected'));
  begin
    tok2 := public.create_invite(org_a, 'amigo@fincapp.test', 'manager');
    res := res || jsonb_build_array(jsonb_build_array('El Encargado no puede invitar', false, 'creó la invitación'));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('El Encargado no puede invitar', sqlerrm = 'forbidden', sqlerrm));
  end;
  delete from public.memberships where org_id = org_a and user_id = u_dueno_a;
  get diagnostics n = row_count;
  res := res || jsonb_build_array(jsonb_build_array('El Encargado no puede sacar al Dueño', n = 0, n));
  select count(*) into n from public.records where org_id = org_b;
  res := res || jsonb_build_array(jsonb_build_array('El Encargado de A no ve registros de B', n = 0, n));
  reset role;

  -- ===== Precios regionales (solo Pro) =====
  insert into public.regional_prices(region, esp, dest, price, week, source, kind)
  values ('Alto Valle (prueba)', 'manzana', 'mercado_interno', 420, current_date, 'prueba-e2e', 'productor'),
         ('Alto Valle (prueba)', 'pera',    'exportacion',     510, current_date, 'prueba-e2e', 'exportacion');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u_dueno_a, 'email', 'dueno.a@fincapp.test', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u_dueno_a::text, true);
  set local role authenticated;
  select count(*) into n from public.regional_prices where source = 'prueba-e2e';
  res := res || jsonb_build_array(jsonb_build_array('Plan Gratis no ve precios regionales', n = 0, n));
  reset role;
  update public.organizations set plan = 'pro', plan_expires_at = now() + interval '30 days' where id = org_a;   -- lo que haría el webhook de pago
  set local role authenticated;
  select count(*) into n from public.regional_prices where source = 'prueba-e2e';
  res := res || jsonb_build_array(jsonb_build_array('Con Pro el Dueño A ve los precios', n = 2, n));
  r := public.sync_push(org_a, jsonb_build_array(
    jsonb_build_object('op', 'op-a6', 'entity', 'finca', 'id', finca_a2, 'hlc', base_ms || '-00020-dueno', 'set', jsonb_build_object('nombre', 'Segunda'))));
  res := res || jsonb_build_array(jsonb_build_array('Con Pro se puede cargar una segunda finca', r->'applied' = '["op-a6"]'::jsonb, r));
  reset role;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u_enc_a, 'email', 'encargado.a@fincapp.test', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u_enc_a::text, true);
  set local role authenticated;
  select count(*) into n from public.regional_prices where source = 'prueba-e2e';
  res := res || jsonb_build_array(jsonb_build_array('El Encargado de una empresa Pro ve los precios', n = 2, n));
  reset role;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u_dueno_b, 'email', 'dueno.b@fincapp.test', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u_dueno_b::text, true);
  set local role authenticated;
  select count(*) into n from public.regional_prices where source = 'prueba-e2e';
  res := res || jsonb_build_array(jsonb_build_array('Dueño B (Gratis) sigue sin ver precios', n = 0, n));
  reset role;

  -- ===== Sin sesión (anon) =====
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
  begin
    r := public.sync_pull(org_a, 0, 100);
    res := res || jsonb_build_array(jsonb_build_array('Sin sesión no se puede llamar sync_pull', false, r));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('Sin sesión no se puede llamar sync_pull', sqlstate = '42501', sqlerrm));
  end;
  begin
    select count(*) into n from public.records;
    res := res || jsonb_build_array(jsonb_build_array('Sin sesión no se leen registros', false, n));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('Sin sesión no se leen registros', sqlstate = '42501', sqlerrm));
  end;
  begin
    perform private.is_member(org_a);
    res := res || jsonb_build_array(jsonb_build_array('Sin sesión no se llega a las funciones privadas', false, 'se ejecutó'));
  exception when others then
    res := res || jsonb_build_array(jsonb_build_array('Sin sesión no se llega a las funciones privadas', sqlstate = '42501', sqlerrm));
  end;
  reset role;

  -- ===== Catálogo: lo que ve la API =====
  res := res || jsonb_build_array(jsonb_build_array('Las 4 auxiliares ya no están en public (fuera de /rest/v1/rpc)',
    to_regprocedure('public.is_member(uuid)') is null and to_regprocedure('public.role_in(uuid)') is null
    and to_regprocedure('public.org_is_pro(uuid)') is null and to_regprocedure('public.user_has_pro()') is null, null));
  select string_agg(p.oid::regprocedure::text, ', ') into x from pg_proc p
   where p.pronamespace in ('public'::regnamespace, coalesce(to_regnamespace('private'), 0::oid)) and p.prosecdef
     and coalesce(array_to_string(p.proconfig, ','), '') not like '%search_path=""%';
  res := res || jsonb_build_array(jsonb_build_array('Todas las funciones SECURITY DEFINER de la app tienen search_path vacío (salvo apply_subscription y purge_op_log, que no las llama la API)',
    coalesce(x, '') in ('', 'apply_subscription(text,text,timestamp with time zone), purge_op_log()', 'purge_op_log(), apply_subscription(text,text,timestamp with time zone)'), x));
  select string_agg(p.oid::regprocedure::text, ', ') into x from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE');
  res := res || jsonb_build_array(jsonb_build_array('anon no ejecuta ninguna función SECURITY DEFINER de public', x is null, x));

  select count(*) into fallas from jsonb_array_elements(res) e where not coalesce((e->>1)::boolean, false);
  raise exception 'RESULTADO %', jsonb_build_object('pruebas', jsonb_array_length(res), 'fallas', fallas, 'detalle', res);
end
$prueba$;
