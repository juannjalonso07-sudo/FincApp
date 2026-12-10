import type { Row } from './carencia'
import { ESP } from './catalog'
import { addDays, temporada } from './dates'
import { METODOS as METODOS_RIEGO, type MetodoRiego } from './riego'
import { DEST, ESTADO_ENTREGA, type Cosecha, type Cuadro, type Curacion, type Entrega, type Fertilizacion, type Fertilizante, type Finca, type Monitoreo, type Producto, type Riego, type Trampa } from './types'
import { cuadrosDeCura, diasCarencia, nroCuadro } from './carencia'
import { climaTexto, haTratadas } from './aplicacion'
import { METODOS, cuadrosDeFert, grado, haFertilizadas, unidadesItem } from './fertilizacion'
import { escalaDe, historialTrampa, nombrePlaga, ORGANOS, pctObs } from './monitoreo'
import { siNo, textoCoord, ubicacionFinca } from './finca'

export interface Tabla { titulo: string; cols: string[]; filas: (string | number)[][] }
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

/** Cuaderno de campo de una temporada: lo que pide un auditor (GlobalG.A.P., SENASA) y el empaque. */
export function cuaderno(o: { temp: string; plata?: boolean; fincaId?: string; fincas: Row<Finca>[]; curas: Row<Curacion>[]; cosechas: Row<Cosecha>[]; riegos: Row<Riego>[]; entregas: Row<Entrega>[]; prods: Record<string, Producto>; cuadros?: Row<Cuadro>[]; ferts?: Row<Fertilizacion>[]; fertilizantes?: Record<string, Fertilizante>; mons?: Row<Monitoreo>[]; trampas?: Record<string, Trampa> }): Tabla[] {
  const fn = (id: string) => o.fincas.find((f) => f.id === id)?.f.n ?? '—', dest = (id: string) => o.fincas.find((f) => f.id === id)?.f.dest ?? 'mercado_interno'
  /** "Toda la finca" o los números de cuadro ("1, 4, 7"), como los ve el productor en la grilla. */
  const qs = (fincaId: string, ids: string[] | null | undefined) => {
    if (!ids || !ids.length) return 'Toda la finca'
    const cols = o.fincas.find((f) => f.id === fincaId)?.f.cols ?? 1
    const qs = ids.map((id) => o.cuadros?.find((c) => c.id === id)).filter(Boolean).map((c) => c!.f).sort((a, b) => nroCuadro(a, cols) - nroCuadro(b, cols))
    return qs.length ? qs.map((c) => c.nom?.trim() || String(nroCuadro(c, cols))).join(', ') : 'Cuadros ya quitados'
  }
  const enT = (d: string) => temporada(d) === o.temp, deF = (id: string) => !o.fincaId || id === o.fincaId, ord = <T extends { f: { fecha: string } }>(a: T, b: T) => (a.f.fecha < b.f.fecha ? -1 : 1)
  // Columnas del registro de aplicaciones de las BPA obligatorias (SENASA) y de GlobalG.A.P.: quién aplicó, con qué máquina, cuánto caldo, el clima y quién la indicó.
  const curas: Tabla = { titulo: 'Aplicaciones fitosanitarias', cols: ['Fecha', 'Hora', 'Finca', 'Cuadros', 'Ha tratadas', 'Producto', 'Principio activo', 'N° SENASA', 'Lote', 'Vencimiento del lote', 'Plaga', 'Dosis', 'Caldo (L/ha)', 'Caldo total (L)', 'Máquina', 'Aplicador', 'Clima', 'Responsable técnico', 'Receta', 'Carencia (días)', 'Libre desde', 'Nota'], filas: [] }
  for (const c of o.curas.filter((c) => enT(c.f.fecha)).sort(ord)) for (const cu of c.f.cu.filter(deF)) {
    const ha0 = haTratadas(c.f, cu, o.fincas, o.cuadros ?? []), ha = ha0 === undefined ? undefined : Math.round(ha0 * 100) / 100, caldo = c.f.caldo ?? undefined, total = caldo !== undefined && ha !== undefined ? Math.round(caldo * ha) : ''
    for (const it of c.f.items) {
      const p = o.prods[it.p], car = it.car ?? p; const d = car ? diasCarencia(car, dest(cu)) : 0
      curas.filas.push([dmy(c.f.fecha), c.f.hora ?? '', fn(cu), qs(cu, cuadrosDeCura(c.f, cu)), ha ?? '', car?.n ?? p?.n ?? '—', p?.t ?? '', p?.senasa ?? '', it.lote?.l ?? '', it.lote?.vto ? dmy(it.lote.vto) : '', it.plaga ?? '', `${it.dosis} ${p?.u ?? ''}`.trim(), caldo ?? '', total, c.f.maq ?? '', c.f.apl ?? '', climaTexto(c.f.clima), c.f.resp ?? '', c.f.receta ?? '', d, dmy(addDays(c.f.fecha, d)), c.f.nota ?? ''])
    }
  }
  // Fertilizaciones: qué, cuánto y cómo, con las unidades de N, P₂O₅ y K₂O por hectárea que salen del grado de la etiqueta.
  const fer: Tabla = { titulo: 'Fertilizaciones', cols: ['Fecha', 'Hora', 'Finca', 'Cuadros', 'Ha', 'Método', 'Fertilizante', 'Grado (N-P₂O₅-K₂O)', 'Dosis por ha', 'Total aplicado', 'N (kg/ha)', 'P₂O₅ (kg/ha)', 'K₂O (kg/ha)', 'Equipo', 'Aplicador', 'Responsable técnico', 'Nota'], filas: [] }
  for (const x of (o.ferts ?? []).filter((x) => enT(x.f.fecha)).sort(ord)) for (const cu of x.f.cu.filter(deF)) {
    const ha0 = haFertilizadas(x.f, cu, o.fincas, o.cuadros ?? []), ha = ha0 === undefined ? undefined : Math.round(ha0 * 100) / 100
    for (const it of x.f.items) {
      const p = o.fertilizantes?.[it.p], g = it.g ?? p, u = unidadesItem(it, p), un = g?.u ?? 'kg/ha', r = (v: number) => Math.round(v * 100) / 100
      fer.filas.push([dmy(x.f.fecha), x.f.hora ?? '', fn(cu), qs(cu, cuadrosDeFert(x.f, cu)), ha ?? '', METODOS[x.f.met] ?? '', g?.n ?? '—', g ? grado(g) : '', `${it.dosis} ${un}`, ha !== undefined ? `${r(it.dosis * ha)} ${un.replace('/ha', '')}` : '', u ? u.N : '', u ? u.P : '', u ? u.K : '', x.f.maq ?? '', x.f.apl ?? '', x.f.resp ?? '', x.f.nota ?? ''])
    }
  }
  // Monitoreo de plagas (BPA: registro de monitoreo que justifica cada aplicación) y estados fenológicos.
  const mons = (o.mons ?? []).filter((m) => enT(m.f.fecha) && deF(m.f.cu)).sort(ord)
  const tra: Tabla = { titulo: 'Monitoreo de trampas', cols: ['Fecha', 'Finca', 'Trampa', 'Cuadro', 'Plaga', 'Capturas', 'Días desde la lectura anterior', 'Capturas por semana', 'Umbral (por semana)', 'Pasó el umbral', 'Cambios', 'Monitoreó', 'Nota'], filas: [] }
  const dias: Record<string, Record<string, { dias: number | null; sem: number | null }>> = {}
  for (const id of new Set((o.mons ?? []).flatMap((m) => (m.f.lect ?? []).map((l) => l.t)))) for (const h of historialTrampa({ id, f: o.trampas?.[id] ?? ({} as Trampa) }, o.mons ?? [])) (dias[h.id] ??= {})[id] = { dias: h.dias, sem: h.sem }
  for (const m of mons) for (const l of m.f.lect ?? []) {
    const t = o.trampas?.[l.t], g = l.g ?? (t ? { n: t.n, plaga: t.plaga, pn: t.pn, umbral: t.umbral ?? null } : undefined), d = dias[m.id]?.[l.t], umbral = t?.umbral ?? g?.umbral ?? null
    tra.filas.push([dmy(m.f.fecha), fn(m.f.cu), g?.n ?? '—', t?.cuadro ? qs(m.f.cu, [t.cuadro]) : '', g ? nombrePlaga(g.plaga, g.pn) : '—', l.n, d?.dias ?? '', d?.sem ?? '', umbral ?? '', umbral !== null && d?.sem != null ? (d.sem >= umbral ? 'Sí' : 'No') : '', [l.cap && 'Cápsula', l.piso && 'Piso'].filter(Boolean).join(', '), m.f.quien ?? '', m.f.nota ?? ''])
  }
  const obs: Tabla = { titulo: 'Observaciones de plagas en planta', cols: ['Fecha', 'Finca', 'Cuadros', 'Plaga o enfermedad', 'Qué se revisó', 'Revisados', 'Con plaga o daño', '%', 'Monitoreó', 'Nota'], filas: [] }
  for (const m of mons) for (const x of m.f.obs ?? []) obs.filas.push([dmy(m.f.fecha), fn(m.f.cu), qs(m.f.cu, x.cuadros), nombrePlaga(x.plaga, x.pn), (ORGANOS[x.org] ?? ORGANOS.plantas)[1], x.rev, x.con, pctObs(x) ?? '', m.f.quien ?? '', m.f.nota ?? ''])
  const fen: Tabla = { titulo: 'Estados fenológicos', cols: ['Fecha', 'Finca', 'Cultivo', 'Cuadros', 'Estado', 'Escala', 'Monitoreó'], filas: [] }
  for (const m of mons) for (const x of m.f.fen ?? []) fen.filas.push([dmy(m.f.fecha), fn(m.f.cu), ESP[x.esp]?.n ?? x.esp, x.cuadros?.length ? qs(m.f.cu, x.cuadros) : 'Todos los del cultivo', x.et, escalaDe(x.esp).escala, m.f.quien ?? ''])
  const cos: Tabla = { titulo: 'Cosechas', cols: ['Fecha', 'Finca', 'Cuadros', 'Destino', 'Bines', 'Kg', 'Cosecha en carencia'], filas: o.cosechas.filter((c) => enT(c.f.fecha) && deF(c.f.cu)).sort(ord).map((c) => [dmy(c.f.fecha), fn(c.f.cu), qs(c.f.cu, c.f.cuadros), DEST[c.f.dest], c.f.n, Math.round(c.f.n * c.f.kgBin), c.f.carencia ? `Sí: ${c.f.carencia.motivo}` : 'No']) }
  const rie: Tabla = { titulo: 'Riegos', cols: ['Fecha', 'Finca', 'Cuadros', 'Horas', 'm³', 'mm', 'm³/ha', 'Cómo se calculó'], filas: o.riegos.filter((r) => enT(r.f.fecha) && deF(r.f.cu)).sort(ord).map((r) => [dmy(r.f.fecha), fn(r.f.cu), qs(r.f.cu, r.f.cuadros), r.f.horas, r.f.m3, r.f.mm, r.f.m3ha ?? '', r.f.met === 'manual' ? 'Medido a mano' : r.f.met === 'mixto' ? 'Por horas (varios sistemas)' : r.f.met && r.f.met in METODOS_RIEGO ? `Por horas (${METODOS_RIEGO[r.f.met as MetodoRiego].n.toLowerCase()})` : 'Por horas']) }
  // Sin `plata` (el Encargado) no van el precio ni la moneda.
  const plata = o.plata ?? true
  const ent: Tabla = { titulo: 'Entregas', cols: ['Fecha', 'Finca', 'Comprador', 'Remito', 'Bines', 'Kg', ...(plata ? ['Precio/kg', 'Moneda'] : []), 'Estado'], filas: o.entregas.filter((e) => enT(e.f.fecha) && deF(e.f.cu)).sort(ord).map((e) => [dmy(e.f.fecha), fn(e.f.cu), e.f.comprador, e.f.remito, e.f.bins, e.f.kg, ...(plata ? [e.f.precio ?? '', e.f.moneda] : []), ESTADO_ENTREGA[e.f.estado]]) }
  // Datos de cada finca (RENSPA, RUT, catastro, derecho de riego): los pide el auditor al principio del cuaderno.
  const fin: Tabla = { titulo: 'Datos de las fincas', cols: ['Finca', 'Domicilio', 'Hectáreas', 'Ubicación (lat, long)', 'RENSPA', 'RUT', 'Vence el RUT', 'Catastro', 'N.º de irrigación', 'Casa', 'Galpón', 'Corriente eléctrica'],
    filas: o.fincas.filter((f) => deF(f.id)).map(({ f }) => { const u = ubicacionFinca(f); return [f.n, f.dom ?? '', f.ha ?? '', u ? textoCoord(u) : '', f.renspa ?? '', f.rut ?? '', f.rutVto ? dmy(f.rutVto) : '', f.catastro ?? '', f.irr ?? '', siNo(f.casa), siNo(f.galpon), siNo(f.luz)] }) }
  return [curas, fer, tra, obs, fen, cos, rie, ent, fin]
}

/** CSV que Excel en español abre bien: separador `;`, coma decimal y BOM UTF-8. Neutraliza fórmulas (=, +, -, @) por seguridad. */
export function csv(t: Tabla): string {
  const cell = (v: string | number) => {
    let s = typeof v === 'number' ? String(v).replace('.', ',') : v
    if (/^[=+\-@\t\r]/.test(s) && typeof v !== 'number') s = `'${s}`
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '﻿' + [t.cols, ...t.filas].map((r) => r.map(cell).join(';')).join('\r\n')
}
