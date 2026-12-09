/** Superficie de un polígono [lat, lng] en hectáreas (proyección local equirectangular: error < 0,5 % en lotes de campo). */
export function areaHa(pts: [number, number][]): number {
  if (pts.length < 3) return 0
  const R = 6371008.8, lat0 = (pts.reduce((s, p) => s + p[0], 0) / pts.length) * Math.PI / 180
  const xy = pts.map(([la, lo]) => [R * (lo * Math.PI / 180) * Math.cos(lat0), R * (la * Math.PI / 180)])
  let a = 0; for (let i = 0; i < xy.length; i++) { const [x1, y1] = xy[i], [x2, y2] = xy[(i + 1) % xy.length]; a += x1 * y2 - x2 * y1 }
  return Math.round((Math.abs(a) / 2 / 10_000) * 100) / 100
}
export function centro(pts: [number, number][]): [number, number] | null {
  if (!pts.length) return null
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]
}
/** Distancia en metros entre dos puntos [lat, lng] (equirectangular: sobra para distancias de una finca). */
export function distanciaM(a: [number, number], b: [number, number]): number {
  const R = 6371008.8, r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos(((a[0] + b[0]) / 2) * r), y = (b[0] - a[0]) * r
  return Math.hypot(x, y) * R
}
export const puntoMedio = (a: [number, number], b: [number, number]): [number, number] => [+((a[0] + b[0]) / 2).toFixed(6), +((a[1] + b[1]) / 2).toFixed(6)]

/** Saca puntos sobrantes de un trazo a mano alzada (Douglas-Peucker) sin moverse más de `tolM` metros del dedo. */
export function simplificar(pts: [number, number][], tolM: number): [number, number][] {
  if (pts.length < 3) return pts.slice()
  const lat0 = pts[0][0] * Math.PI / 180, R = 6371008.8, k = Math.PI / 180
  const xy = pts.map(([la, lo]) => [lo * k * Math.cos(lat0) * R, la * k * R])
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1
  const pila: [number, number][] = [[0, pts.length - 1]]
  while (pila.length) {
    const [a, b] = pila.pop()!, [ax, ay] = xy[a], [bx, by] = xy[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy)
    let max = -1, idx = -1
    for (let i = a + 1; i < b; i++) {
      const [px, py] = xy[i], d = L ? Math.abs(dy * px - dx * py + bx * ay - by * ax) / L : Math.hypot(px - ax, py - ay)
      if (d > max) { max = d; idx = i }
    }
    if (max > tolM && idx > 0) { keep[idx] = 1; pila.push([a, idx], [idx, b]) }
  }
  return pts.filter((_, i) => keep[i]).map(([la, lo]) => [+la.toFixed(6), +lo.toFixed(6)] as [number, number])
}
/** Metros que mide un píxel de pantalla en ese zoom y latitud (Web Mercator). */
export const metrosPorPixel = (lat: number, zoom: number) => 156543.03392 * Math.cos(lat * Math.PI / 180) / 2 ** zoom

/**
 * Imagen satelital: UNA sola fuente para toda la app.
 * - Con clave de ArcGIS Location Platform (`VITE_ESRI_KEY`): imagen Esri en alta definición. Esri permite apps comerciales
 *   con clave propia; gratis hasta 2 millones de cuadritos por mes. Obliga a mostrar "Powered by Esri".
 * - Sin clave: Sentinel-2 cloudless 2016 de EOX (CC BY 4.0, uso comercial citando la fuente), 10 m por píxel.
 * Ojo: server.arcgisonline.com (sin clave) NO se puede usar en una app comercial.
 */
export interface CapaSat { url: string; etiquetas?: string; attr: string; tileSize: number; zoomOffset: number; maxNativeZoom: number; hd: boolean }
export function capaSatelital(clave?: string): CapaSat {
  const k = clave?.replace(/\s+/g, '')   // al copiar la clave a veces se cuela un salto de línea
  if (k) {
    const t = `?token=${encodeURIComponent(k)}`
    // La imagen viene del servicio World Imagery (tiles de 256 px); los nombres de lugares, del servicio de tiles estáticos (512 px).
    return { url: `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}${t}`,
      etiquetas: `https://static-map-tiles-api.arcgis.com/arcgis/rest/services/static-basemap-tiles-service/v1/arcgis/imagery/labels/static/tile/{z}/{y}/{x}${t}`,
      tileSize: 256, zoomOffset: 0, maxNativeZoom: 19, hd: true,
      attr: 'Powered by <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a> | Source: Esri, Vantor, GeoEye, Earthstar Geographics, CNES/Airbus DS, USDA, USGS, AeroGRID, IGN, and the GIS User Community' }
  }
  return { url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2016_3857/default/g/{z}/{y}/{x}.jpg', tileSize: 256, zoomOffset: 0, maxNativeZoom: 15, hd: false,
    attr: 'Sentinel-2 cloudless — <a href="https://s2maps.eu" target="_blank" rel="noopener">s2maps.eu</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)' }
}

/** Lugares que se marcan con un ícono dentro de la finca. */
export const LUGARES = { casa: 'Casa', galpon: 'Galpón', pozo: 'Pozo o bomba', represa: 'Represa', porton: 'Portón', otro: 'Otro' } as const
export type TipoLugar = keyof typeof LUGARES
