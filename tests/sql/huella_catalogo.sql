-- =====================================================================================
-- FincApp · Huella del catálogo de la base
-- -------------------------------------------------------------------------------------
-- Un md5 de todo lo que define el esquema de la app: columnas, restricciones, índices,
-- policies, funciones (cuerpo, SECURITY DEFINER, search_path y permisos) de public y
-- private, RLS, tipos, el catálogo entity_types, permisos de tablas y columnas, permisos
-- de los schemas y comentarios de tablas. Solo lee el catálogo: no cambia nada.
--
-- Sirve para probar que una migración "no cambia nada" (misma huella antes y después) y
-- que dos caminos llegan al mismo esquema. La usan los tests (tests/migraciones.test.ts)
-- y se puede correr en el SQL Editor antes y después de aplicar una migración.
-- La huella de producción no es igual a la local: allá las funciones creadas a mano
-- tienen fin de línea CRLF y existen roles propios de Supabase.
-- =====================================================================================
select md5(string_agg(x, E'\n' order by x)) as huella from (
select 'col '||c.relname||'.'||a.attname||' '||format_type(a.atttypid,a.atttypmod)||' nn='||a.attnotnull||' def='||coalesce(pg_get_expr(d.adbin,d.adrelid),'') x
from pg_attribute a join pg_class c on c.oid=a.attrelid left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
where c.relnamespace='public'::regnamespace and c.relkind='r' and a.attnum>0 and not a.attisdropped
union all select 'con '||conrelid::regclass::text||' '||conname||' '||pg_get_constraintdef(oid) from pg_constraint where connamespace='public'::regnamespace
union all select 'idx '||indexname||' '||indexdef from pg_indexes where schemaname='public'
union all select 'pol '||tablename||'.'||policyname||' '||cmd||' '||roles::text||' '||coalesce(qual,'')||' / '||coalesce(with_check,'') from pg_policies where schemaname='public'
union all select 'fn '||p.oid::regprocedure::text||' '||md5(p.prosrc)||' def='||p.prosecdef||' vol='||p.provolatile::text||' cfg='||coalesce(p.proconfig::text,'')||' acl='||coalesce(p.proacl::text,'default') from pg_proc p where p.pronamespace in ('public'::regnamespace, coalesce(to_regnamespace('private'), 0::oid))
union all select 'rls '||relname||' '||relrowsecurity||' '||relforcerowsecurity from pg_class where relnamespace='public'::regnamespace and relkind='r'
union all select 'enum '||t.typname||' '||string_agg(e.enumlabel, ',' order by e.enumsortorder) from pg_type t join pg_enum e on e.enumtypid=t.oid where t.typnamespace='public'::regnamespace group by t.typname
union all select 'et '||name||' '||owner_only||' '||coalesce(manager_fields::text,'null') from public.entity_types
union all select 'tacl '||c.relname||' '||coalesce((select string_agg(e.grantee::regrole::text||':'||e.privilege_type, ',' order by e.grantee::regrole::text, e.privilege_type) from aclexplode(c.relacl) e),'null') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','S')
union all select 'cacl '||c.relname||'.'||a.attname||' '||coalesce((select string_agg(e.grantee::regrole::text||':'||e.privilege_type, ',' order by e.grantee::regrole::text, e.privilege_type) from aclexplode(a.attacl) e),'') from pg_attribute a join pg_class c on c.oid=a.attrelid where c.relnamespace='public'::regnamespace and a.attacl is not null
union all select 'nsp '||nspname||' '||coalesce(nspacl::text,'') from pg_namespace where nspname in ('public','private')
union all select 'cmt '||c.relname||' '||obj_description(c.oid,'pg_class') from pg_class c where c.relnamespace='public'::regnamespace and obj_description(c.oid,'pg_class') is not null
) s;
