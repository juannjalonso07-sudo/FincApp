import type { CapacitorConfig } from '@capacitor/cli'

// App de Android: empaqueta la misma app web (dist/). Ver docs/CELULARES.md.
// appId es el nombre definitivo en Google Play: no se puede cambiar después de publicar.
const config: CapacitorConfig = {
  appId: 'app.fincapp',
  appName: 'FincApp',
  webDir: 'dist',
  android: { backgroundColor: '#FFFFFF' },
}
export default config
