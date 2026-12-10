import type { Cuadro, Producto } from './types'
import { addDays } from './dates'
import { calcularRiego, type RiegoCfg } from './riego'
import { derivedId } from '../lib/ids'
import { okId } from './servicios'
/**
 * PRODUCTOS DE EJEMPLO para empezar. Las carencias son orientativas:
 * el productor DEBE verificarlas en la etiqueta del producto y en la normativa vigente (SENASA / país de destino).
 */
export const PRODUCTOS_EJEMPLO: Producto[] = [
  { n: 'Spinosad', t: 'Insecticida', c: 7, e: 10, d: 0.15, u: 'L/ha', pr: null },
  { n: 'Oxicloruro de cobre', t: 'Fungicida cúprico', c: 7, e: 7, d: 2, u: 'kg/ha', pr: null },
  { n: 'Abamectina', t: 'Acaricida', c: 21, e: 28, d: 0.5, u: 'L/ha', pr: null },
  { n: 'Azufre mojable', t: 'Fungicida', c: 1, e: 3, d: 3, u: 'kg/ha', pr: null },
  { n: 'Tebuconazol', t: 'Fungicida sistémico', c: 14, e: 21, d: 0.8, u: 'L/ha', pr: null },
  { n: 'Aceite mineral', t: 'Coadyuvante', c: 0, e: 0, d: 5, u: 'L/ha', pr: null },
]

/**
 * FINCA DE EJEMPLO: datos inventados para ver la app llena antes de cargar los propios.
 * Las fechas se arman alrededor de `hoy`, así siempre hay una cura en carencia, una ya libre, cosechas y riegos recientes.
 * Se guarda en una base aparte del equipo (nunca se sincroniza): ver `ejemploDbName` en src/app/DataProvider.tsx.
 */
export const NOMBRE_FINCA_EJEMPLO = 'Finca de ejemplo'
export interface Item { entity: string; id: string; fields: Record<string, unknown> }
export function fincaDeEjemplo(hoy: string, id: () => string): Item[] {
  const fincaId = id(), out: Item[] = [], add = (entity: string, fields: Record<string, unknown>, i = id()) => { out.push({ entity, id: i, fields }); return i }
  const geo: [number, number][] = [[-33.5772, -69.0331], [-33.5772, -69.0305], [-33.5794, -69.0305], [-33.5794, -69.0331]]
  add('finca', { n: NOMBRE_FINCA_EJEMPLO, dest: 'exportacion', cols: 3, rows: 4, ha: 6, geo,
    lug: [{ id: id(), t: 'casa', n: 'Casa', p: [-33.5774, -69.0328] }, { id: id(), t: 'pozo', n: 'Pozo', p: [-33.5792, -69.0307] }] }, fincaId)
  const base = { finca_id: fincaId, ha: 1, nota: '', viv: 'Vivero Los Andes', dh: 4.5, dp: 2.5, dens: 889 }
  const durazno = { ...base, esp: 'durazno', estado: 'produccion', anio: 2016, cond: 'Tatura (en V)', pie: 'Nemaguard' }
  const ciruela = { ...base, esp: 'ciruela', estado: 'produccion', anio: 2014, cond: 'Vaso', pie: 'Mariana 2624' }
  const d = [add('cuadro', { ...durazno, i: 0, j: 0, var: 'Elegant Lady' }), add('cuadro', { ...durazno, i: 1, j: 0, var: 'Elegant Lady' }), add('cuadro', { ...durazno, i: 2, j: 0, var: 'Pavía Catherina', nom: 'Lote del fondo' })]
  const c = [add('cuadro', { ...ciruela, i: 0, j: 1, var: 'D’Agen' }), add('cuadro', { ...ciruela, i: 1, j: 1, var: 'Santa Rosa' })]
  // Plano: callejón entre los cuadros y el fondo, con la pileta de riego, la bomba y la entrada (no son cuadros de cultivo).
  const elem = (tipo: string, i: number, j: number, w = 1, nom = '') => add('cuadro', { finca_id: fincaId, i, j, w, h: 1, tipo, nom, ha: 0, esp: '', var: '', anio: 2016, dens: null, estado: 'vacio', nota: '' })
  elem('pasillo', 0, 2, 3, 'Callejón principal'); elem('pileta', 0, 3, 1, 'Pileta de riego'); elem('bomba', 1, 3); elem('entrada', 2, 3, 1, 'Tranquera')
  add('cuadro', { ...base, esp: 'cereza', estado: 'joven', anio: 2024, var: 'Lapins', cond: 'Multieje (KGB / UFO)', pie: 'Gisela 6', i: 2, j: 1, nota: 'Recién plantado: todavía no produce.' })

  const prod: Record<string, string> = {}
  // Precios de referencia (por L o kg) solo para que la pantalla Costos muestre algo: no se copian a los productos propios.
  const PRECIO: Record<string, number> = { Spinosad: 210000, 'Oxicloruro de cobre': 9500, Abamectina: 38000, 'Azufre mojable': 2600, Tebuconazol: 42000, 'Aceite mineral': 3200 }
  for (const p of PRODUCTOS_EJEMPLO) prod[p.n] = add('producto', { ...p, pr: PRECIO[p.n] ?? null })
  // Stock del galpón: compras con lote y vencimiento; las curas de abajo toman el lote solas y lo usado se descuenta.
  const lote: Record<string, { m: string; l: string; vto: string }> = {}
  const compra = (n: string, cant: number, l: string, vto: string, dias: number) => { lote[n] = { m: add('movstock', { fecha: addDays(hoy, dias), tipo: 'compra', clase: 'producto', p: prod[n], cant, lote: l, vto, prov: 'Agroinsumos del Valle', doc: `Rto 0002-000${4410 + cant}` }), l, vto } }
  compra('Oxicloruro de cobre', 25, 'OX-2391', addDays(hoy, 540), -40); compra('Aceite mineral', 40, 'AM-0715', addDays(hoy, 720), -40)
  compra('Spinosad', 1, 'SP-24118', addDays(hoy, 400), -30); compra('Tebuconazol', 5, 'TB-1102', addDays(hoy, 45), -30)
  const item = (n: string, dosis: number, plaga?: string) => { const p = PRODUCTOS_EJEMPLO.find((x) => x.n === n)!; return { p: prod[n], dosis, ...(plaga ? { plaga } : {}), car: { n: p.n, c: p.c, e: p.e }, ...(lote[n] ? { lote: lote[n] } : {}) } }
  const apl = { hora: '07:30', apl: 'Pedro Gómez', resp: 'Ing. Agr. Laura Díaz (MP 1234)', maq: 'Turbopulverizadora 2000 L', caldo: 1500 }
  add('curacion', { fecha: addDays(hoy, -25), cu: [fincaId], items: [item('Oxicloruro de cobre', 2, 'Torque'), item('Aceite mineral', 5)], nota: '', ...apl, clima: { viento: 5, dir: 'S', temp: 16, hum: 60, cielo: 'Despejado' } })
  add('curacion', { fecha: addDays(hoy, -12), cu: [fincaId], items: [item('Spinosad', 0.15, 'Grafolita')], nota: '', ...apl, clima: { viento: 8, dir: 'SE', temp: 21, hum: 50, cielo: 'Despejado' } })
  add('curacion', { fecha: addDays(hoy, -4), cu: [fincaId], cuadros: { [fincaId]: d }, items: [item('Tebuconazol', 0.8, 'Monilia')], nota: 'Solo los duraznos, por las lluvias.', ...apl, clima: { viento: 4, dir: 'N', temp: 19, hum: 70, cielo: 'Nublado' } })

  const cuadrilla = add('cuadrilla', { n: 'Cuadrilla Los Álamos', jefe: 'Ramón Ortiz', personas: 10, tarifa: 3500, activa: true })
  add('cosecha', { cu: fincaId, fecha: addDays(hoy, -6), dest: 'mercado_interno', n: 12, kgBin: 400, carencia: null, cuadrilla, cuadros: c })
  add('cosecha', { cu: fincaId, fecha: addDays(hoy, -1), dest: 'exportacion', n: 8, kgBin: 380, carencia: null, cuadrilla, cuadros: c })
  add('entrega', { fecha: addDays(hoy, -6), cu: fincaId, dest: 'mercado_interno', comprador: 'Mercado Central (puesto 214)', remito: '0001-00004521', bins: 12, kg: 4800, precio: 650, moneda: 'ARS', estado: 'recibida' })
  // Dos temporadas anteriores (cosecha, venta y gastos grandes) para que Costos tenga con qué comparar entre temporadas.
  for (const [dd, bins, kgBin, precio, poda, gasoil] of [[-730, 30, 390, 180, 250000, 90000], [-365, 36, 400, 380, 520000, 150000]] as const) {
    add('cosecha', { cu: fincaId, fecha: addDays(hoy, dd), dest: 'mercado_interno', n: bins, kgBin, carencia: null, cuadrilla, cuadros: [...d, ...c] })
    add('entrega', { fecha: addDays(hoy, dd + 5), cu: fincaId, dest: 'mercado_interno', comprador: 'Mercado Central (puesto 214)', remito: '', bins, kg: bins * kgBin, precio, moneda: 'ARS', estado: 'liquidada' })
    add('gasto', { fecha: addDays(hoy, dd - 150), cu: fincaId, cuadros: [], cat: 'mano_obra', desc: 'Poda de invierno', monto: poda, moneda: 'ARS' })
    add('gasto', { fecha: addDays(hoy, dd - 40), cu: fincaId, cuadros: [], cat: 'combustible', desc: 'Gasoil del tractor', monto: gasoil, moneda: 'ARS' })
  }

  // Riego: goteo con 2 goteros de 4 L/h por planta; la app calcula el agua con las horas.
  const cfg: RiegoCfg = { finca_id: fincaId, met: 'goteo', gpp: 2, qg: 4, costoM3: 45 }
  add('riegocfg', { ...cfg }, derivedId(fincaId, 'riegocfg'))
  const regados = out.filter((x) => x.entity === 'cuadro' && !x.fields.tipo).map((x) => ({ id: x.id, f: x.fields as unknown as Cuadro }))
  for (const dd of [-10, -6, -2]) { const c = calcularRiego(cfg, regados, 8); if (c.ok) add('riego', { cu: fincaId, fecha: addDays(hoy, dd), horas: 8, cuadros: [], m3: c.r.m3, mm: c.r.mm, m3ha: c.r.m3ha, det: c.r.det, met: c.r.met }) }
  add('gasto', { fecha: addDays(hoy, -20), cu: fincaId, cuadros: [], cat: 'combustible', desc: 'Gasoil del tractor', monto: 180000, moneda: 'ARS' })
  // Labores de terceros: un raleo aprobado (suma en Costos) y una pulverización por aprobar.
  const raleo = { fecha: addDays(hoy, -15), cu: fincaId, cuadros: d, prov: cuadrilla, labor: 'raleo', u: 'jornal', cant: 12, tarifa: 35000, moneda: 'ARS', carg: { n: 'Pedro Gómez' } }
  const raleoId = add('servicio', raleo)
  add('servicio_ok', { s: raleoId, estado: 'aprobado', cant: 12, tarifa: 35000, moneda: 'ARS', monto: 420000, apr: { u: 'ejemplo', n: 'Dueño de ejemplo', f: addDays(hoy, -14) }, motivo: '' }, okId(raleoId))
  add('servicio', { fecha: addDays(hoy, -2), cu: fincaId, cuadros: [], prov: null, provN: 'Pulverizaciones Pérez', labor: 'pulverizacion', u: 'ha', cant: 4, tarifa: 28000, moneda: 'ARS', nota: 'Con su turbo', carg: { n: 'Pedro Gómez' } })
  add('turno', { cu: fincaId, dias: [1, 4], hora: '06:00', horas: 8, resp: 'Pedro Gómez', activo: true })

  add('tarea', { t: 'Revisar trampas de grafolita', cu: fincaId, fecha: hoy, hecha: false })
  add('tarea', { t: 'Raleo en los duraznos', cu: fincaId, fecha: addDays(hoy, 3), hecha: false })
  add('tarea', { t: 'Limpiar filtros del goteo', cu: fincaId, fecha: addDays(hoy, -3), hecha: true })
  return out
}
