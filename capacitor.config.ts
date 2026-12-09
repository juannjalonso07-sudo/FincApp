import type { CapacitorConfig } from '@capacitor/cli'

// App de Android: empaqueta la misma app web (dist/). Ver docs/CELULARES.md.
// appId es el nombre definitivo en Google Play: no se puede cambiar después de publicar.
const config: CapacitorConfig = {
  appId: 'app.fincapp',
  appName: 'FincApp',
  webDir: 'dist',
  android: { backgroundColor: '#FFFFFF' },
  // Pantallas con cámara en la pantalla o muesca: Capacitor pasa las zonas seguras como --safe-area-inset-* (ver styles.css).
  plugins: { SystemBars: { insetsHandling: 'css' } },
}
export default config
