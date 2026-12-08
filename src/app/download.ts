import { Capacitor } from '@capacitor/core'

/** Descarga un archivo generado en el equipo. El enlace temporal se libera recién después de que empezó la descarga.
 *  En la app de Android no existen las descargas del navegador: se guarda el archivo y se abre "Compartir"
 *  para que la persona lo mande por WhatsApp, lo guarde en Drive o en Archivos. */
export async function download(name: string, data: BlobPart, type: string) {
  if (Capacitor.isNativePlatform()) return compartirNativo(name, new Blob([data], { type }))
  const u = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(u), 60_000)
}

async function compartirNativo(name: string, blob: Blob) {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
  const base64 = await new Promise<string>((ok, mal) => {
    const r = new FileReader(); r.onerror = () => mal(r.error); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.readAsDataURL(blob)
  })
  const { uri } = await Filesystem.writeFile({ path: name, data: base64, directory: Directory.Cache })
  try { await Share.share({ title: name, files: [uri] }) } catch (e) { if (!/cancel/i.test(String((e as Error)?.message ?? e))) throw e }   // cerrar Compartir no es un error
}
