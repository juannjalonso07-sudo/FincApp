# Publicar FincApp: paso a paso

## 1. Supabase (una sola vez)
1. **Base de datos**: ya está al día. Las migraciones están en `supabase/migrations` y figuran en el historial de Supabase (ver `supabase/README.md`). **No vuelvas a correr** los archivos de `supabase/legacy`: `0003_hardening.sql` deja sin andar la sincronización.
2. **Authentication → Sign In / Providers → Email**: volvé a activar *Confirm email* antes de abrir al público.
3. **Authentication → URL Configuration**: *Site URL* = la dirección pública de la app (por ej. `https://tuusuario.github.io/fincapp/`).
4. **Edge Functions** (con la CLI de Supabase, desde la carpeta del proyecto):
   ```bash
   npx supabase login
   npx supabase link --project-ref lxcomomwiprwgnazloql
   npx supabase secrets set MP_ACCESS_TOKEN=APP_USR-... MP_WEBHOOK_SECRET=... PRO_PRICE_ARS=9900 APP_URL=https://tuusuario.github.io/fincapp
   npx supabase functions deploy mp-checkout
   npx supabase functions deploy mp-baja
   npx supabase functions deploy cuenta-borrar
   npx supabase functions deploy mp-webhook --no-verify-jwt
   npx supabase functions deploy precios-mcba --no-verify-jwt
   npx supabase functions deploy piche
   ```
5. **Piche (asistente de IA)**: necesita una clave de la API de Anthropic. Es una cuenta aparte del plan de claude.ai y se paga por uso.
   1. Entrá a https://console.anthropic.com y creá la organización "FincApp".
   2. *Billing*: cargá saldo prepago (por ej. 10 USD). Cuando se termina, Piche deja de responder; nunca se cobra de más.
   3. *Limits*: poné un tope de gasto mensual (por ej. 20 USD).
   4. *API keys* → *Create key* → nombre "FincApp Piche". Copiala (se ve una sola vez).
   5. En Supabase: *Edge Functions → Secrets → Add new secret*: nombre `ANTHROPIC_API_KEY`, valor la clave. (O con la CLI: `npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...`.) La clave nunca va en la app ni en el repo.
   6. Publicá la función: `npx supabase functions deploy piche`.
   Topes por empresa: Gratis 5 consultas por mes, Pro 300 (`public.piche_limite` y `src/plans/plans.ts`). Cada consulta con Claude Opus 5.5 cuesta entre 1 y 2 centavos de dólar; si busca en internet, unos 3 a 4.
6. **Programar tareas** (Integrations → Cron, o SQL con `pg_cron` + `pg_net`): ver `docs/PRECIOS.md` y la limpieza semanal `select purge_op_log();`.

## 2. App web / PWA para celulares (GitHub Pages)
1. Subí el proyecto a un repositorio de GitHub (por ej. `fincapp`).
2. *Settings → Secrets and variables → Actions*:
   - **Secrets**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (la *publishable key*).
   - **Variables**: `VITE_PRO_PRICE_ARS`, `VITE_CONTACT_EMAIL`, `VITE_LEGAL_NAME`, `VITE_LEGAL_CUIT`.
3. *Settings → Pages → Source*: **GitHub Actions**. Cada push a `main` corre los tests y publica.
4. En el celular: abrí la dirección en Chrome (Android) → menú ⋮ → **Instalar app**. En iPhone: Safari → Compartir → **Agregar a inicio**.
5. **Página de descarga** para compartir: `https://<usuario>.github.io/<repo>/descargar/` (Windows, Android y iPhone). Ver `docs/CELULARES.md`.

## 3. Instalador de Windows (.exe)
El workflow `release.yml` lo arma solo en cada push a `main` (job *windows-installer*) y lo publica en *Releases* como `FincApp-Windows.exe`, junto con el `.apk` de Android si está la llave de firma (ver `docs/CELULARES.md`). La página de descarga siempre ofrece la última versión.
Windows va a mostrar "editor desconocido" hasta que se firme el instalador con un certificado de firma de código.

## 4. Lo que hay que probar a mano antes de lanzar
- Registro real con confirmación de correo, invitación a un Encargado en otro equipo y sincronización entre los dos.
- Un pago real de Mercado Pago (o en su modo de prueba con usuarios de prueba) → el plan pasa a Pro solo; baja → conserva Pro hasta fin del período.
- Instalar la PWA en un Android y en un iPhone, cortar la señal y cargar una cura.
- Instalar el `.apk` en un Android, cortar la señal y cargar una cura; exportar un PDF (se abre Compartir).
