# Migraciones viejas: NO volver a correr

Estos cuatro archivos armaron la base de producción y se corrieron a mano en el SQL Editor antes del 7/12/2026. Ese estado quedó registrado en `../migrations/20261207174230_baseline_esquema_existente.sql`, y las migraciones siguientes lo cambiaron.

Qué pasa si se vuelven a correr sobre la base de hoy (probado con PGlite):
- `0003_hardening.sql` corre sin error y reinstala el `sync_push` y el `create_org` viejos, que buscan las funciones auxiliares (`role_in`, `org_is_pro`) en `public`. Desde el 7/12/2026 esas funciones están en `private`, así que **la sincronización deja de andar**.
- `0001`, `0002` y `0004` fallan antes de terminar: chocan con lo que ya existe o con funciones que ya no están en `public`. En la prueba no dejaron cambios porque el archivo entero se deshace, pero no hay motivo para correrlos.

Se guardan como historia y porque `tests/migraciones.test.ts` los usa para probar que las migraciones nuevas aplican bien encima de la historia real.
