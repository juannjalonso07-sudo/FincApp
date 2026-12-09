import type { CapacitorConfig } from '@capacitor/cli'

// App de Android: empaqueta la misma app web (dist/). Ver docs/CELULARES.md.
// appId es el nombre definitivo en Google Play: no se puede cambiar después de publicar.
const config: CapacitorConfig = {
  appId: 'app.fincapp',
  appName: 'FincApp',
  webDir: 'dist',
  android: { backgroundColor: '#FFFFFF' },
  // Pantallas con cámara en la pantalla o muesca: Capacitor pasa las zonas seguras como --safe-area-inset-* (ver styles.css).
  plugins: {
    SystemBars: { insetsHandling: 'css' },
    // Actualizaciones de la web sin reinstalar (src/app/actualizar.ts), en modo manual y sin servidores de terceros:
    // los paquetes salen del último release de GitHub. Sin estadísticas ni canales de Capgo.
    CapacitorUpdater: { autoUpdate: false, updateUrl: '', statsUrl: '', channelUrl: '', appReadyTimeout: 15000 },
  },
}
export default config
