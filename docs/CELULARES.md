# Celulares y página de descarga

## Qué hay
- **Página de descarga**: `descargar/index.html` + `src/descargar/` (sin React). Se publica con la app en GitHub Pages: `https://<usuario>.github.io/<repo>/descargar/`. Detecta el equipo (Android, iPhone, Windows) y pone primero el que corresponde. Consulta la última versión publicada en GitHub (`releases/latest`) para mostrar los botones; si GitHub no responde usa las direcciones fijas `releases/latest/download/FincApp-Windows.exe` y `.../FincApp-Android.apk`.
- **Android**: app nativa con Capacitor (`capacitor.config.ts`, carpeta `android/`). Empaqueta la misma app web; se arma con `FINCAPP_NATIVO=1 npm run build` (sin service worker ni página de descarga) y `npx cap sync android`. La CLI de Capacitor pide Node 24.
- **iPhone**: por ahora se instala desde Safari (Compartir → Agregar a inicio). Para la App Store hacen falta la cuenta de Apple (99 USD/año) y `npx cap add ios` en una Mac o en un servicio de compilación.
- **Windows**: el instalador de Tauri de siempre.

## Cómo se publica
`.github/workflows/release.yml`, en cada push a `main`:
1. Arma el `.exe` (Windows) y el `.apk` (Android, solo si está la llave de firma).
2. Los sube a la versión publicada `v<version de package.json>` (la crea si no existe). Para sacar una versión nueva, subí `version` en `package.json`.

## Llave de firma de Android (una sola vez)
Android solo deja actualizar una app si la versión nueva viene firmada con **la misma llave**. Si se pierde, la gente tiene que desinstalar y volver a instalar. Guardala en un lugar seguro además de GitHub.

En GitHub: *Settings → Secrets and variables → Actions → New repository secret*:
- `ANDROID_KEYSTORE_BASE64`: el archivo `.jks` en base64 (`base64 -w0 fincapp.jks`).
- `ANDROID_KEYSTORE_PASSWORD`: la contraseña de la llave (alias `fincapp`).

Para crear una llave nueva: `keytool -genkeypair -v -keystore fincapp.jks -alias fincapp -keyalg RSA -keysize 2048 -validity 10000`.

Sin esos secrets el workflow igual compila una versión de prueba para comprobar que no se rompió nada, pero no publica el `.apk`.

## Detalles de la app nativa
- Descargas (PDF, CSV, copias): en Android se abre "Compartir" (`src/app/download.ts`, plugins `@capacitor/filesystem` y `@capacitor/share`).
- Ubicación: permisos en `android/app/src/main/AndroidManifest.xml`; se piden recién cuando la persona toca "Mi ubicación".
- El pago de Mercado Pago se abre en el navegador del celular; el plan pasa a Pro por el webhook y la app lo recibe al sincronizar.
- Ícono: copiado de `src-tauri/icons/android`. Pantalla de inicio: `android/app/src/main/res/drawable*/splash.png`.
- `appId` = `app.fincapp`: es el nombre definitivo en Google Play.

## Google Play (cuando se decida)
Cuenta de desarrollador: 25 USD una vez, con DNI. Las cuentas personales nuevas tienen que hacer una prueba cerrada con 12 personas durante 14 días antes de publicar. Play pide `.aab`: `./gradlew bundleRelease` con la misma llave.
Desde 2027 Android pide que todo instalador venga de un desarrollador verificado, también fuera de Play: con la cuenta de Play ya queda cubierto.
