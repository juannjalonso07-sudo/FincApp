import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useAuth } from '../AuthProvider'
import { useData } from '../DataProvider'
import { useCuadros, useCuras, useFincas, useProductos, topEsp, type Nav } from '../hooks'
import { estadoFinca, libreDe } from '../../domain/carencia'
import { todayISO } from '../../domain/dates'
import { ESP } from '../../domain/catalog'
import { areaHa, capaSatelital, centro, LUGARES, metrosPorPixel, puntoMedio, simplificar, type TipoLugar } from '../../domain/geo'
import type { Lugar } from '../../domain/types'
import { can } from '../../plans/plans'
import { fruitSvg } from '../../domain/fruit'
import { uuidv7 } from '../../lib/ids'
import { Icon, iconHtml } from '../../ui/icons'
import { Empty } from '../ui'

type P = [number, number]
/** Cómo se marca el contorno: tocando las esquinas, pasando el dedo como con un lápiz, o solo acomodando los puntos. */
type Modo = 'tocar' | 'trazar' | 'ajustar'
const CAPA = capaSatelital(import.meta.env.VITE_ESRI_KEY as string | undefined)
const MAX_PUNTOS = 600   // el servidor rechaza cambios de más de 64 KB: 600 puntos ocupan ~15 KB
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim()
const fix = (ll: L.LatLng): P => [+ll.lat.toFixed(6), +ll.lng.toFixed(6)]
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function Mapa({ go, preset }: Nav) {
  const org = useAuth().org!, { store } = useData(), fincas = useFincas(), cuadros = useCuadros(), curas = useCuras(), { map: prods } = useProductos()
  const box = useRef<HTMLDivElement>(null), mapRef = useRef<L.Map | null>(null), shapes = useRef<L.LayerGroup | null>(null), draft = useRef<L.LayerGroup | null>(null), yo = useRef<L.LayerGroup | null>(null)
  const [sel, setSel] = useState<string | null>(preset?.fincaId ?? null), [msg, setMsg] = useState<string | null>(null), [tileErr, setTileErr] = useState(false)
  // Contorno en edición + historial para "Deshacer".
  const [draw, setDrawRaw] = useState<P[] | null>(null), [hist, setHist] = useState<P[][]>([]), [modo, setModo] = useState<Modo>('tocar'), [vtx, setVtx] = useState<number | null>(null), [zoom, setZoom] = useState(0)
  // Lugar con ícono: primero se toca el mapa, después se elige qué es.
  const [lugar, setLugar] = useState<{ p: P | null; t: TipoLugar; n: string } | null>(null), [lugSel, setLugSel] = useState<string | null>(null)
  const owner = can.editarPlano(org.role), hoy = todayISO()
  const estados = useMemo(() => Object.fromEntries(fincas.map((f) => [f.id, estadoFinca(libreDe(f.id, f.f.dest, curas, prods), hoy)])), [fincas, curas, prods, hoy])
  const finca = fincas.find((f) => f.id === sel) ?? null, ha = draw ? areaHa(draw) : 0

  const setDraw = (next: P[] | null, guardarHist = true) => { if (guardarHist && draw) setHist((h) => [...h.slice(-49), draw]); setDrawRaw(next); setVtx(null) }
  const empezar = (pts: P[]) => { setHist([]); setVtx(null); setLugar(null); setMsg(null); setDrawRaw(pts); setModo(pts.length >= 3 ? 'ajustar' : 'tocar') }
  const salir = () => { setDrawRaw(null); setHist([]); setVtx(null) }
  const deshacer = () => { const prev = hist[hist.length - 1]; if (!prev) return; setHist(hist.slice(0, -1)); setDrawRaw(prev); setVtx(null); if (prev.length < 3) setModo('tocar') }

  // Crear el mapa una sola vez, con la única imagen satelital de la app.
  useEffect(() => {
    if (!box.current || mapRef.current) return
    const m = L.map(box.current, { zoomControl: false, attributionControl: true, maxZoom: 20 }).setView([-33.0, -68.8], 9)   // Mendoza por defecto
    L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(m)
    m.attributionControl.setPrefix(false)
    const opts = { tileSize: CAPA.tileSize, zoomOffset: CAPA.zoomOffset, maxNativeZoom: CAPA.maxNativeZoom, maxZoom: 20, crossOrigin: true }
    let errs = 0
    L.tileLayer(CAPA.url, { ...opts, attribution: CAPA.attr }).on('tileerror', () => { if (++errs === 4) setTileErr(true) }).on('tileload', () => { errs = 0; setTileErr(false) }).addTo(m)
    if (CAPA.etiquetas) L.tileLayer(CAPA.etiquetas, { tileSize: 512, zoomOffset: -1, maxNativeZoom: 19, maxZoom: 20, crossOrigin: true }).addTo(m)   // nombres de pueblos y rutas, como en Google Maps
    m.on('zoomend', () => setZoom(m.getZoom()))
    shapes.current = L.layerGroup().addTo(m); draft.current = L.layerGroup().addTo(m); yo.current = L.layerGroup().addTo(m); mapRef.current = m
    return () => { m.remove(); mapRef.current = null }
  }, [])

  // Mientras se marca algo, las otras fincas no atrapan los toques (si no, tocar dentro de un contorno no marcaría nada).
  useEffect(() => { mapRef.current?.getContainer().classList.toggle('editing', !!draw || !!lugar) }, [!!draw, !!lugar])

  // Fincas: contorno con color por carencia, pin con la fruta y el nombre, lugares con su ícono.
  useEffect(() => {
    const g = shapes.current, m = mapRef.current; if (!g || !m) return
    g.clearLayers(); const all: L.LatLng[] = []
    for (const f of fincas) {
      const editando = !!draw && sel === f.id, pts = f.f.geo
      if (pts && pts.length >= 3 && !editando) {
        const e = estados[f.id], col = e?.libre ? css('--brote-500') : css('--tierra-600'), esp = topEsp(cuadros, f.id) ?? 'otro'
        const poly = L.polygon(pts, { color: col, weight: sel === f.id ? 4 : 2.5, fillOpacity: sel === f.id ? 0.25 : 0.14 }).addTo(g).on('click', () => setSel(f.id))
        poly.bindTooltip(`${esc(f.f.n)} · ${e?.libre ? 'lista para cosechar' : `en carencia, faltan ${e?.faltan} días`}`, { sticky: true })
        L.marker(centro(pts)!, { icon: L.divIcon({ className: 'map-pin', html: `<span class="pin" style="--pin:${col}">${fruitSvg(esp, 20)}</span><b>${esc(f.f.n)}</b>`, iconSize: [40, 48], iconAnchor: [20, 46] }), keyboard: false, riseOnHover: true }).addTo(g).on('click', () => setSel(f.id))
        all.push(...pts.map((p) => L.latLng(p)))
      }
      for (const l of f.f.lug ?? []) {
        L.marker(l.p, { icon: L.divIcon({ className: `map-poi ${lugSel === l.id ? 'on' : ''}`, html: `<span>${iconHtml(l.t, 18)}</span>`, iconSize: [34, 34], iconAnchor: [17, 17] }), keyboard: false })
          .bindTooltip(esc(l.n || LUGARES[l.t as TipoLugar] || 'Lugar'), { direction: 'top', offset: [0, -16] }).addTo(g)
          .on('click', () => { setSel(f.id); setLugSel(l.id) })
        all.push(L.latLng(l.p))
      }
    }
    if (all.length && !draw && !sel && !lugar) m.fitBounds(L.latLngBounds(all).pad(0.3), { maxZoom: 17 })
  }, [fincas, estados, cuadros, sel, !!draw, lugSel])

  // Contorno en edición: puntos que se arrastran, y "+" en el medio de cada lado para agregar un punto y curvar el borde.
  useEffect(() => {
    const m = mapRef.current, g = draft.current; if (!m || !g) return
    g.clearLayers(); m.getContainer().classList.toggle('drawing', !!draw && modo !== 'ajustar'); m.getContainer().classList.toggle('tracing', !!draw && modo === 'trazar')
    if (!draw) return
    const color = css('--brote-400'), cerrado = draw.length >= 3
    const forma = cerrado ? L.polygon(draw, { color, weight: 3, fillOpacity: 0.18, interactive: false }) : L.polyline(draw, { color, weight: 3, dashArray: '6 6', interactive: false })
    forma.addTo(g)
    if (modo === 'trazar') return   // al trazar, todo el mapa es la hoja: sin puntos que se puedan agarrar por error
    const vivo = (pts: P[]) => (forma as L.Polyline).setLatLngs(pts)
    draw.forEach((p, i) => {
      const mk = L.marker(p, { draggable: true, keyboard: false, icon: L.divIcon({ className: `map-vtx ${draw.length > 14 ? 'chico' : ''} ${i === 0 && modo === 'tocar' && cerrado ? 'first' : ''} ${vtx === i ? 'on' : ''}`, iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(g)
      mk.on('drag', () => { const c = draw.slice(); c[i] = fix(mk.getLatLng()); vivo(c) })
      mk.on('dragend', () => { const c = draw.slice(); c[i] = fix(mk.getLatLng()); setDraw(c) })
      mk.on('click', () => { if (i === 0 && modo === 'tocar' && cerrado) { setModo('ajustar'); return } setVtx(vtx === i ? null : i) })
    })
    if (draw.length >= 2) {
      const lados = cerrado ? draw.length : draw.length - 1
      for (let i = 0; i < lados; i++) {
        const a = draw[i], b = draw[(i + 1) % draw.length]
        if (m.latLngToContainerPoint(a).distanceTo(m.latLngToContainerPoint(b)) < 56) continue   // lado corto en pantalla: sin "+" para no amontonar
        const mk = L.marker(puntoMedio(a, b), { draggable: true, keyboard: false, icon: L.divIcon({ className: 'map-mid', html: '<span>+</span>', iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(g)
        const con = (p: P) => { const c = draw.slice(); c.splice(i + 1, 0, p); return c }
        mk.on('drag', () => vivo(con(fix(mk.getLatLng()))))
        mk.on('dragend', () => setDraw(con(fix(mk.getLatLng()))))
        mk.on('click', () => setDraw(con(fix(mk.getLatLng()))))
      }
    }
    if (modo !== 'tocar') return
    const add = (e: L.LeafletMouseEvent) => { if (draw.length < MAX_PUNTOS) setDraw([...draw, fix(e.latlng)]) }
    m.on('click', add); return () => { m.off('click', add) }
  }, [draw, modo, vtx, zoom])

  // Trazar con el dedo: el mapa deja de moverse y el dedo dibuja como un lápiz; al soltar se limpian los puntos de más.
  useEffect(() => {
    const m = mapRef.current; if (!m || !draw || modo !== 'trazar') return
    const el = m.getContainer(), g = draft.current!
    m.dragging.disable(); m.touchZoom.disable(); m.doubleClickZoom.disable()
    let linea: L.Polyline | null = null, pts: P[] = [], id: number | null = null
    const at = (e: PointerEvent) => fix(m.mouseEventToLatLng(e as unknown as MouseEvent))
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('.leaflet-control, .map-tools, .map-hud, .map-fab')) return
      id = e.pointerId; el.setPointerCapture?.(e.pointerId); pts = [at(e)]
      linea = L.polyline(pts, { color: css('--brote-400'), weight: 4, interactive: false }).addTo(g); e.preventDefault()
    }
    const move = (e: PointerEvent) => { if (id !== e.pointerId || !linea) return; pts.push(at(e)); linea.addLatLng(pts[pts.length - 1]) }
    const up = (e: PointerEvent) => {
      if (id !== e.pointerId) return; id = null; linea?.remove(); linea = null
      let tol = Math.max(0.5, metrosPorPixel(m.getCenter().lat, m.getZoom()) * 2.5)
      let s = simplificar(pts, tol); while (s.length > MAX_PUNTOS) s = simplificar(s, (tol *= 1.6))
      if (s.length >= 3) { setDraw(s); setModo('ajustar') } else setMsg('El trazo quedó muy corto. Pasá el dedo por todo el borde de la finca.')
    }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up)
      linea?.remove(); m.dragging.enable(); m.touchZoom.enable(); m.doubleClickZoom.enable()
    }
  }, [!!draw, modo])

  // Marcar un lugar: el próximo toque en el mapa lo ubica (y se puede arrastrar para corregir).
  useEffect(() => {
    const m = mapRef.current, g = draft.current; if (!m || !g || !lugar) return
    g.clearLayers(); m.getContainer().classList.toggle('drawing', !lugar.p)
    if (lugar.p) {
      const mk = L.marker(lugar.p, { draggable: true, keyboard: false, icon: L.divIcon({ className: 'map-poi on', html: `<span>${iconHtml(lugar.t, 18)}</span>`, iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(g)
      mk.on('dragend', () => setLugar((l) => l && { ...l, p: fix(mk.getLatLng()) }))
    }
    const put = (e: L.LeafletMouseEvent) => setLugar((l) => l && { ...l, p: fix(e.latlng) })
    m.on('click', put); return () => { m.off('click', put); g.clearLayers(); m.getContainer().classList.remove('drawing') }
  }, [lugar])

  async function guardarContorno() {
    if (!finca || !draw || draw.length < 3) return setMsg('Marcá al menos 3 puntos sobre el mapa.')
    if (ha > 20_000) return setMsg('El contorno mide más de 20.000 ha: acercá el mapa a tu finca y volvé a marcarla.')
    await store.patch('finca', finca.id, { geo: draw, ha }); salir(); setMsg(`Contorno guardado: ${ha.toLocaleString('es-AR')} ha.`)
  }
  async function guardarLugar() {
    if (!finca || !lugar?.p) return
    const l: Lugar = { id: uuidv7(), t: lugar.t, n: lugar.n.trim().slice(0, 60), p: lugar.p }
    await store.patch('finca', finca.id, { lug: [...(finca.f.lug ?? []), l] }); setLugar(null); setMsg(`${l.n || LUGARES[lugar.t]} marcado en ${finca.f.n}.`)
  }
  async function quitarLugar(id: string) {
    if (!finca) return
    await store.patch('finca', finca.id, { lug: (finca.f.lug ?? []).filter((l) => l.id !== id) }); setLugSel(null)
  }
  function ubicarme() {
    if (!navigator.geolocation) return setMsg('Este equipo no puede dar tu ubicación.')
    navigator.geolocation.getCurrentPosition((p) => {
      const ll: P = [p.coords.latitude, p.coords.longitude]; mapRef.current?.setView(ll, 17); yo.current?.clearLayers()
      L.circle(ll, { radius: p.coords.accuracy, color: css('--helada-600'), weight: 1, fillOpacity: 0.12, interactive: false }).addTo(yo.current!)
      L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: css('--helada-600'), fillOpacity: 1 }).addTo(yo.current!)
    }, () => setMsg('No pudimos obtener tu ubicación. Revisá el permiso de ubicación.'), { enableHighAccuracy: true, timeout: 10_000 })
  }
  const verFinca = (id: string) => {
    setSel(id); const f = fincas.find((x) => x.id === id), pts = [...(f?.f.geo ?? []), ...(f?.f.lug ?? []).map((l) => l.p)]
    if (pts.length) mapRef.current?.fitBounds(L.latLngBounds(pts.map((p) => L.latLng(p))).pad(0.4), { maxZoom: 18 })
  }
  const lugarSel = finca?.f.lug?.find((l) => l.id === lugSel) ?? null
  const ayuda = !draw ? '' : modo === 'trazar' ? 'Pasá el dedo (o el mouse) por todo el borde de la finca, sin soltar.'
    : modo === 'tocar' ? (draw.length < 3 ? `Tocá el mapa en cada esquina (${draw.length}/3)` : `${ha.toLocaleString('es-AR')} ha · ${draw.length} puntos`)
    : `${ha.toLocaleString('es-AR')} ha · ${draw.length} puntos`

  return <div className="page wide map-page">
    <header className="pagehead"><div><h1>Mapa</h1><p className="muted">Tocá una finca para verla. El color muestra si está en carencia.</p></div></header>
    {tileErr && <p className="banner warn" role="status">No se pudo cargar la imagen satelital. {navigator.onLine ? 'Probá de nuevo en un rato.' : 'Sin conexión: se ven solo las zonas que ya miraste antes.'}</p>}
    <div className="map-wrap"><div ref={box} className="map" role="region" aria-label="Mapa satelital de tus fincas" />
      <button className="map-fab" onClick={ubicarme} aria-label="Mi ubicación" title="Mi ubicación"><Icon n="ubicar" size={22} /></button>
      {draw && <div className="map-tools" role="toolbar" aria-label="Cómo marcar el contorno">
        {([['tocar', 'lapiz', 'Tocar esquinas'], ['trazar', 'dedo', 'Trazar con el dedo'], ['ajustar', 'mover', 'Mover puntos']] as const).map(([k, ic, t]) =>
          <button key={k} className={modo === k ? 'on' : ''} aria-pressed={modo === k} onClick={() => setModo(k)} disabled={k === 'ajustar' && draw.length < 3}><Icon n={ic} size={18} /><span>{t}</span></button>)}
        <button onClick={deshacer} disabled={!hist.length} aria-label="Deshacer" title="Deshacer"><Icon n="deshacer" size={18} /><span>Deshacer</span></button>
      </div>}
      {draw && <div className="map-hud" role="status"><div><strong>{ayuda}</strong>
          {modo === 'ajustar' && <small className="muted">Arrastrá un punto para moverlo. Arrastrá un “+” para curvar ese borde.</small>}
          {modo === 'tocar' && draw.length >= 3 && <small className="muted">Tocá el primer punto para cerrar, o guardá cuando quieras.</small>}</div>
        <div className="quick">
          {vtx !== null && draw.length > 3 && <button className="btn small" onClick={() => setDraw(draw.filter((_, i) => i !== vtx))}>Borrar punto</button>}
          {draw.length > 0 && <button className="btn small ghost" onClick={() => { setDraw([]); setModo('tocar') }}>Empezar de nuevo</button>}
          <button className="btn small ghost" onClick={salir}>Cancelar</button>
          <button className="btn small primary" disabled={draw.length < 3} onClick={guardarContorno}>Guardar contorno</button></div></div>}
      {lugar && <div className="map-hud" role="status"><div><strong>{lugar.p ? '¿Qué hay acá?' : 'Tocá el mapa donde está el lugar'}</strong>
          {lugar.p && <div className="chips" role="group" aria-label="Tipo de lugar">{(Object.keys(LUGARES) as TipoLugar[]).map((k) =>
            <button key={k} className={`chip ${lugar.t === k ? 'on' : ''}`} aria-pressed={lugar.t === k} onClick={() => setLugar({ ...lugar, t: k })}><Icon n={k} size={16} /> {LUGARES[k]}</button>)}</div>}
          {lugar.p && <input className="map-name" placeholder="Nombre (opcional): “Pozo 2”, “Galpón de empaque”…" value={lugar.n} maxLength={60} onChange={(e) => setLugar({ ...lugar, n: e.target.value })} />}</div>
        <div className="quick"><button className="btn small ghost" onClick={() => setLugar(null)}>Cancelar</button>
          <button className="btn small primary" disabled={!lugar.p} onClick={guardarLugar}>Guardar lugar</button></div></div>}
      {!draw && !lugar && lugarSel && <div className="map-hud" role="status"><div className="f-n"><strong><Icon n={lugarSel.t} size={16} /> {lugarSel.n || LUGARES[lugarSel.t as TipoLugar] || 'Lugar'}</strong><small className="muted">{finca?.f.n}</small></div>
        <div className="quick">{owner && <button className="btn small ghost" onClick={() => quitarLugar(lugarSel.id)}>Quitar</button>}<button className="btn small" onClick={() => setLugSel(null)}>Cerrar</button></div></div>}
    </div>
    {!CAPA.hd && <p className="muted small">Vista satelital básica (2016). Con la clave de Esri se ve en alta definición.</p>}
    {msg && <p className="note ok" role="status">{msg}</p>}
    <section className="card"><h2>Tus fincas</h2>{!fincas.length ? <Empty>Primero cargá una finca en “Fincas”.</Empty> :
      <div className="flist">{fincas.map((f) => { const e = estados[f.id], esp = topEsp(cuadros, f.id), n = f.f.lug?.length ?? 0; return <div key={f.id} className={`frow ${sel === f.id ? 'on' : ''}`} onClick={() => verFinca(f.id)} role="button" tabIndex={0} onKeyDown={(ev) => { if (ev.key === 'Enter') (ev.currentTarget as HTMLElement).click() }}>
        <span className="f-n"><strong>{esp && <span className="fruit" dangerouslySetInnerHTML={{ __html: fruitSvg(esp, 18) }} />}{f.f.n}</strong><small className="muted">{f.f.geo?.length ? `${(f.f.ha ?? areaHa(f.f.geo)).toLocaleString('es-AR')} ha dibujadas` : 'Sin contorno'}{n ? ` · ${n} ${n === 1 ? 'lugar' : 'lugares'}` : ''}{esp ? ` · ${ESP[esp]?.n}` : ''}</small></span>
        <span className="quick" style={{ margin: 0, justifyContent: 'flex-end' }}><span className={`pill2 ${e?.libre ? 'ok' : 'warn'}`}>{e?.libre ? 'Libre' : `Carencia: ${e?.faltan} d`}</span>
          {owner && <button className="btn small" onClick={(ev) => { ev.stopPropagation(); verFinca(f.id); empezar(f.f.geo?.slice() ?? []) }}>{f.f.geo?.length ? 'Editar contorno' : 'Dibujar contorno'}</button>}
          {owner && <button className="btn small ghost" onClick={(ev) => { ev.stopPropagation(); verFinca(f.id); salir(); setLugSel(null); setMsg(null); setLugar({ p: null, t: 'casa', n: '' }) }}>Marcar lugar</button>}
          <button className="btn small ghost" onClick={(ev) => { ev.stopPropagation(); go('curacion', { fincaId: f.id }) }}>Registrar cura</button></span></div> })}</div>}
      {!owner && <p className="muted small">Los contornos y los lugares los marcan el Dueño y el Agrimensor.</p>}</section>
  </div>
}
