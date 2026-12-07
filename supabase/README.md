# Base de datos de FincApp (Supabase)

## Qué hay en cada carpeta
- `migrations/`: el esquema actual, como migraciones versionadas. Producción tiene aplicadas todas las de esta carpeta y figuran en el historial de Supabase (*Database → Migrations*):

  | Versión | Migración | Qué hace |
  |---|---|---|
  | `20261207174230` | `baseline_esquema_existente` | Registra el esquema que había al 7/12/2026. En producción no cambió nada; en una base vacía arma todo. |
  | `20261207174231` | `seguridad_funciones_schema_private` | Pasa las funciones auxiliares de RLS al schema `private`, fija `search_path` vacío y deja `sync_pull` y `org_is_pro` como SECURITY INVOKER. |
  | `20261207174232` | `op_log_solo_via_rpc` | Documenta que `op_log` no tiene policies a propósito: solo se usa por RPC. |
  | `20261207174233` | `indice_invites_org_id` | Índice para la clave foránea `invites.org_id`. |
  | `20261207174234` | `permisos_service_role_edge_functions` | Permisos que necesitan las Edge Functions con la clave `service_role`. |
  | `20261207205532` | `regional_prices_unico_por_columnas` | Índice único de `regional_prices` por columnas, para que el upsert de `precios-mcba` funcione. |

- `legacy/`: `0001`–`0004`, los archivos que se corrieron a mano en el SQL Editor antes del 7/12/2026. **No se vuelven a correr** (ver `legacy/README.md`).
- `functions/`: Edge Functions.

## Cambios nuevos
1. Crear el archivo con la CLI: `npx supabase migration new nombre_descriptivo`. Queda como `migrations/<AAAAMMDDHHMMSS>_nombre_descriptivo.sql`.
2. Agregar su test. `tests/migraciones.test.ts` ya prueba que todas las migraciones arman la base desde cero, que se pueden volver a correr y que pasan la prueba de punta a punta.
3. Antes de aplicar: revisar el SQL, anotar qué podría romper y correr los advisors de seguridad y rendimiento.
4. Aplicar con `npx supabase db push`, que corre solo lo que falta y lo registra en el historial. Si se corre a mano en el SQL Editor, hay que registrar la versión en `supabase_migrations.schema_migrations`; si no, la CLI la va a querer correr de nuevo.
5. Después: volver a correr los advisors y la prueba de punta a punta.

## Pruebas que se pueden correr en producción
- `tests/sql/seguridad_punta_a_punta.sql`: 42 chequeos de sincronización, invitaciones y aislamiento entre empresas. **No deja datos**: termina siempre con un error a propósito (`RESULTADO {...}`) que deshace todo; solo avanza el contador `records_seq`.
- `tests/sql/huella_catalogo.sql`: un md5 del esquema que solo lee el catálogo. Sirve para comprobar que algo "no cambió nada" (misma huella antes y después).
