import type { Row } from './carencia'
import { addDays, diffDays } from './dates'
import { numero } from './aplicacion'
import type { Cuadro, FenFinca, LecturaTrampa, Monitoreo, ObsPlaga, OrganoObs, Trampa } from './types'

// =====================================================================================
// Monitoreo de plagas y fenología.
// Fuentes:
//  - ISCAMEN, "Programa de lucha contra Carpocapsa y Grafolita" (capacitación): trampas de feromona, 1 cada 5 ha
//    (mínimo 2 por finca, a 100 m), leerlas 2 veces por semana, cambiar el piso con más de 50 polillas de carpocapsa
//    o 70 de grafolita, cápsula según el fabricante. https://www.iscamen.com.ar/pdf/capacitacion/carpocapsa.pdf
//  - INIA (Uruguay), Manual AFRUPI de frutales 2016, lepidópteros: carpocapsa, curar con 3 a 4 capturas por trampa
//    por semana o 1 % de fruta con daño reciente; grafolita, decidir por brotes dañados.
//  - Gobierno de Mendoza (Dir. de Agricultura y Contingencias Climáticas), Manual de fenología: escalas de
//    Baggiolini (vid, durazno, ciruela, cereza), Felipe (almendro) y BBCH (olivo).
//  - Fleckinger para pepita (manzana, pera, membrillo), la que usa INTA Alto Valle.
// Los umbrales son orientativos: el que decide es el productor con su asesor (cambian con la confusión sexual).
// =====================================================================================

export type TipoTrampa = 'feromona' | 'alimenticia'
export interface InfoPlaga { n: string; cient?: string; trampa?: TipoTrampa; umbral?: number; piso?: number; esp: string[]; org: OrganoObs; nota: string }
const POMACEAS = ['manzana', 'pera', 'membrillo'], CAROZO = ['durazno', 'nectarina', 'damasco', 'ciruela', 'cereza', 'almendro']

/** Plagas y enfermedades que más se monitorean en Mendoza. `umbral`: capturas por trampa por semana (orientativo). `piso`: cambiar el piso pegajoso al pasar esas capturas (ISCAMEN). */
export const PLAGAS: Record<string, InfoPlaga> = {
  carpocapsa: { n: 'Carpocapsa', cient: 'Cydia pomonella', trampa: 'feromona', umbral: 3, piso: 50, esp: [...POMACEAS, 'nogal'], org: 'frutos',
    nota: 'Referencia: curar con 3 a 4 polillas por trampa por semana o con 1 % de fruta con daño reciente (INIA). Con confusión sexual las trampas comunes casi no capturan: usá cápsula 10X y mirá la fruta. Colocá la trampa en botón blanco (pera) o rosado (manzana).' },
  grafolita: { n: 'Grafolita', cient: 'Grapholita molesta', trampa: 'feromona', piso: 70, esp: [...CAROZO, ...POMACEAS], org: 'brotes',
    nota: 'No hay un número oficial de capturas: decidí sobre todo por brotes con larva (revisá 10 plantas por ha). Colocá la trampa al inicio de la floración del carozo.' },
  lobesia: { n: 'Polilla de la vid', cient: 'Lobesia botrana', trampa: 'feromona', esp: ['vid'], org: 'racimos',
    nota: 'Está bajo un programa oficial (SENASA e ISCAMEN): seguí sus alertas para curar. Revisá racimos buscando glomérulos o bayas dañadas.' },
  mosca: { n: 'Mosca del Mediterráneo', cient: 'Ceratitis capitata', trampa: 'alimenticia', esp: [...CAROZO, ...POMACEAS, 'higo', 'granada', 'naranja', 'mandarina', 'kiwi', 'palta'], org: 'frutos',
    nota: 'El ISCAMEN la vigila con su propia red de trampas. Si encontrás fruta picada o moscas, avisale al ISCAMEN.' },
  chanchito: { n: 'Cochinilla harinosa de la vid', cient: 'Planococcus ficus', trampa: 'feromona', esp: ['vid'], org: 'racimos', nota: 'Revisá cepas y racimos: tronco, bajo la corteza y racimos con melaza.' },
  sanjose: { n: 'Cochinilla de San José', cient: 'Diaspidiotus perniciosus', trampa: 'feromona', esp: [...CAROZO, ...POMACEAS], org: 'frutos', nota: 'Mirá ramas y fruta: manchas rojizas alrededor del escudo.' },
  pulgon: { n: 'Pulgón', esp: [...CAROZO, ...POMACEAS], org: 'brotes', nota: 'Contá brotes con colonias.' },
  aranuela: { n: 'Arañuela', esp: [], org: 'hojas', nota: 'Contá hojas con arañuelas (con lupa), en el envés.' },
  trips: { n: 'Trips', esp: ['vid', ...CAROZO], org: 'racimos', nota: 'En floración y cuaje: golpeá racimos o flores sobre una bandeja blanca.' },
  lagartita: { n: 'Lagartita de los racimos', cient: 'Cryptoblabes gnidiella', esp: ['vid'], org: 'racimos', nota: 'Desde envero: contá racimos con daño.' },
  oidio: { n: 'Oídio', esp: [], org: 'hojas', nota: 'Polvillo blanco en hojas, brotes o racimos.' },
  peronospora: { n: 'Peronóspora', esp: ['vid'], org: 'hojas', nota: '“Mancha de aceite” en el haz y pelusa blanca en el envés, después de lluvias.' },
  botrytis: { n: 'Podredumbre de racimos', cient: 'Botrytis cinerea', esp: ['vid'], org: 'racimos', nota: 'Desde envero, sobre todo después de lluvias o granizo.' },
  otra: { n: 'Otra plaga', esp: [], org: 'plantas', nota: '' },
}
export const PLAGAS_TRAMPA = Object.keys(PLAGAS).filter((k) => PLAGAS[k].trampa)
export const ORGANOS: Record<OrganoObs, [string, string]> = { frutos: ['fruto', 'frutos'], brotes: ['brote', 'brotes'], hojas: ['hoja', 'hojas'], racimos: ['racimo', 'racimos'], plantas: ['planta', 'plantas'] }
/** Nombre para mostrar: el de la lista o el que escribió el productor. */
export const nombrePlaga = (k: string, pn?: string) => (k === 'otra' || !PLAGAS[k] ? pn?.trim() || 'Otra plaga' : PLAGAS[k].n)
/** Plagas que tienen sentido para los cultivos de la finca (las sin cultivo, como Arañuela u Oídio, van siempre). */
export function plagasPara(esps: string[], soloTrampa = false): string[] {
  return Object.keys(PLAGAS).filter((k) => (!soloTrampa || PLAGAS[k].trampa) && (!PLAGAS[k].esp.length || !esps.length || PLAGAS[k].esp.some((e) => esps.includes(e))))
}

// ---------------------------------------------------------------------------- Trampas

const ordFecha = <T extends { f: { fecha: string } }>(a: T, b: T) => (a.f.fecha < b.f.fecha ? -1 : a.f.fecha > b.f.fecha ? 1 : 0)
export interface LecturaHist { id: string; fecha: string; n: number; dias: number | null; sem: number | null; cap: boolean; piso: boolean }
/** Lecturas de una trampa de la más vieja a la más nueva, con las capturas pasadas a "por semana" (se leen cada 3 o 4 días, o cada 7). */
export function historialTrampa(t: Row<Trampa>, mons: Row<Monitoreo>[]): LecturaHist[] {
  const out: LecturaHist[] = []
  let antes: string | null = t.f.inst ?? null
  for (const m of [...mons].sort(ordFecha)) {
    const l = m.f.lect?.find((x) => x.t === t.id); if (!l) continue
    const dias = antes ? diffDays(antes, m.f.fecha) : null
    out.push({ id: m.id, fecha: m.f.fecha, n: l.n, dias, sem: porSemana(l.n, dias), cap: !!l.cap, piso: !!l.piso })
    antes = m.f.fecha
  }
  return out
}
/** Capturas por trampa por semana. Sin días (primera lectura sin fecha de colocación) se toma como semanal. */
export function porSemana(n: number, dias: number | null): number | null {
  if (!Number.isFinite(n) || n < 0) return null
  if (dias === null) return n
  if (dias <= 0) return null
  return Math.round((n * 7 / dias) * 10) / 10
}

export interface EstadoTrampa {
  ultima?: LecturaHist; supera: boolean; umbral: number | null
  /** Fecha en que vence la cápsula (si se sabe cuánto dura) y si ya venció. */
  capVence?: string; capVencida: boolean
  /** Capturas desde el último cambio de piso y si conviene cambiarlo (ISCAMEN). */
  enPiso: number; pisoLleno: boolean
  /** Días desde la última lectura (o desde que se colocó). */
  sinLeer: number | null
}
export function estadoTrampa(t: Row<Trampa>, mons: Row<Monitoreo>[], hoy: string): EstadoTrampa {
  const h = historialTrampa(t, mons), ultima = h[h.length - 1]
  const umbral = t.f.umbral ?? null
  const supera = !!ultima && umbral !== null && ultima.sem !== null && ultima.sem >= umbral
  const ultCap = [...h].reverse().find((x) => x.cap)?.fecha ?? t.f.inst
  const capVence = ultCap && t.f.capDias ? addDays(ultCap, t.f.capDias) : undefined
  // Si en una lectura se cambió el piso, lo capturado quedó en el piso viejo: cuenta desde la siguiente.
  const idxPiso = h.map((x) => x.piso).lastIndexOf(true)
  const enPiso = h.slice(idxPiso + 1).reduce((s, x) => s + x.n, 0)
  const limite = PLAGAS[t.f.plaga]?.piso
  const desde = ultima?.fecha ?? t.f.inst
  return { ultima, supera, umbral, capVence, capVencida: !!capVence && capVence <= hoy, enPiso, pisoLleno: !!limite && enPiso > limite, sinLeer: desde ? diffDays(desde, hoy) : null }
}

export interface FormTrampa { n: string; plaga: string; pn: string; cuadro: string; inst: string; umbral: string; capDias: string; nota: string }
export const formTrampaVacio = (finca: string, hoy: string): FormTrampa & { finca: string } => ({ finca, n: '', plaga: '', pn: '', cuadro: '', inst: hoy, umbral: '', capDias: '', nota: '' })
export const formDeTrampa = (t: Trampa): FormTrampa & { finca: string } => ({ finca: t.finca_id, n: t.n, plaga: t.plaga, pn: t.pn ?? '', cuadro: t.cuadro ?? '', inst: t.inst ?? '', umbral: t.umbral != null ? String(t.umbral).replace('.', ',') : '', capDias: t.capDias ? String(t.capDias) : '', nota: t.nota ?? '' })
/** Del formulario a la trampa guardada, o el error para mostrar. Al corregir se mandan vacíos los campos borrados. */
export function trampaDeForm(f: FormTrampa & { finca: string }, hoy: string): { ok: Trampa } | { error: string } {
  if (!f.finca) return { error: 'Elegí la finca de la trampa.' }
  if (!f.plaga) return { error: 'Elegí qué plaga monitorea la trampa.' }
  if (f.plaga === 'otra' && !f.pn.trim()) return { error: 'Escribí el nombre de la plaga.' }
  const n = f.n.trim().replace(/\s+/g, ' ')
  if (!n) return { error: 'Poné un nombre o número a la trampa (por ejemplo “T1” o “Hilera 12”).' }
  if (f.inst && f.inst > hoy) return { error: 'La fecha de colocación no puede ser futura.' }
  let umbral: number | null = null
  if (f.umbral.trim()) { const v = numero(f.umbral); if (v === undefined || v < 0 || v > 1000) return { error: 'Revisá el umbral: capturas por trampa por semana, un número de 0 a 1000.' }; umbral = v }
  let capDias: number | null = null
  if (f.capDias.trim()) { const v = numero(f.capDias); if (v === undefined || !Number.isInteger(v) || v < 1 || v > 365) return { error: 'Revisá cuánto dura la cápsula: días enteros, de 1 a 365.' }; capDias = v }
  return { ok: { n, finca_id: f.finca, plaga: f.plaga, pn: f.plaga === 'otra' ? f.pn.trim() : '', cuadro: f.cuadro || null, inst: f.inst || '', umbral, capDias, nota: f.nota.trim(), activa: true } }
}
/** Nombre sugerido para la próxima trampa de la finca: T1, T2… */
export function proximoNombre(trampas: Row<Trampa>[], finca: string): string {
  const usados = new Set(trampas.filter((t) => t.f.finca_id === finca).map((t) => t.f.n.toUpperCase()))
  for (let i = 1; ; i++) if (!usados.has(`T${i}`)) return `T${i}`
}

// ---------------------------------------------------------------------------- Observaciones en planta

/** Porcentaje con daño o presencia (con un decimal), o null si no se revisó nada. */
export const pctObs = (o: Pick<ObsPlaga, 'rev' | 'con'>) => (o.rev > 0 ? Math.round((o.con / o.rev) * 1000) / 10 : null)
export function textoObs(o: ObsPlaga): string {
  const [uno, varios] = ORGANOS[o.org] ?? ORGANOS.plantas, p = pctObs(o)
  return `${nombrePlaga(o.plaga, o.pn)}: ${o.con} de ${o.rev} ${o.rev === 1 ? uno : varios}${p !== null ? ` (${String(p).replace('.', ',')} %)` : ''}`
}
export function validarObs(o: { plaga: string; pn: string; rev: string; con: string }): string | null {
  if (!o.plaga) return 'Elegí qué plaga o enfermedad miraste.'
  if (o.plaga === 'otra' && !o.pn.trim()) return 'Escribí el nombre de la plaga o enfermedad.'
  const rev = numero(o.rev), con = numero(o.con)
  if (rev === undefined || !Number.isInteger(rev) || rev < 1) return 'Escribí cuántos revisaste (un número entero mayor que 0).'
  if (con === undefined || !Number.isInteger(con) || con < 0) return 'Escribí cuántos tenían la plaga o el daño (0 si ninguno).'
  if (con > rev) return 'Los que tenían daño no pueden ser más que los revisados.'
  return null
}

// ---------------------------------------------------------------------------- Fenología

export interface Estado { k: string; n: string }
const FINAL_FRUTAL: Estado[] = [{ k: 'crec', n: 'Crecimiento del fruto' }, { k: 'mad', n: 'Cambio de color / maduración' }, { k: 'cos', n: 'Cosecha' }, { k: 'pos', n: 'Poscosecha' }, { k: 'hoja', n: 'Caída de hojas' }]
const BAGGIOLINI_DURAZNO: Estado[] = [{ k: 'A', n: 'A · Yemas cerradas' }, { k: 'B', n: 'B · Yemas hinchadas' }, { k: 'C', n: 'C · Cáliz visible' }, { k: 'D', n: 'D · Corola visible' }, { k: 'E', n: 'E · Corola entreabierta' }, { k: 'F', n: 'F · Flor abierta' }, { k: 'G', n: 'G · Caída de pétalos' }, { k: 'H', n: 'H · Fruto cuajado' }, { k: 'I', n: 'I · Fruto sin restos florales' }]
const BAGGIOLINI_CIRUELA: Estado[] = [{ k: 'A', n: 'A · Yemas cerradas' }, { k: 'B', n: 'B · Yemas hinchadas' }, { k: 'C', n: 'C · Botones florales visibles' }, { k: 'D', n: 'D · Corola visible' }, { k: 'E', n: 'E · Corola entreabierta' }, { k: 'F', n: 'F · Flor abierta' }, { k: 'G', n: 'G · Caída de pétalos' }, { k: 'H', n: 'H · Fruto cuajado' }, { k: 'I', n: 'I · Caída del cáliz' }, { k: 'J', n: 'J · Fruto sin restos florales' }]
const FELIPE_ALMENDRO: Estado[] = [{ k: 'A', n: 'A · Yemas cerradas' }, { k: 'B', n: 'B · Yemas hinchadas' }, { k: 'C', n: 'C · Cáliz visible' }, { k: 'D', n: 'D · Corola visible' }, { k: 'E', n: 'E · Estambres visibles' }, { k: 'F', n: 'F · Flor abierta' }, { k: 'G', n: 'G · Caída de pétalos' }, { k: 'H', n: 'H · Fruto cuajado' }, { k: 'I', n: 'I · Fruto sin restos florales' }]
const FLECKINGER: Estado[] = [{ k: 'A', n: 'A · Yema de invierno' }, { k: 'B', n: 'B · Yema hinchada' }, { k: 'C', n: 'C · Puntas verdes' }, { k: 'C3', n: 'C3 · Oreja de ratón' }, { k: 'D', n: 'D · Botones florales visibles' }, { k: 'E', n: 'E · Botón rosado (manzana) o blanco (pera)' }, { k: 'F', n: 'F · Inicio de floración' }, { k: 'F2', n: 'F2 · Plena floración' }, { k: 'G', n: 'G · Caída de pétalos' }, { k: 'H', n: 'H · Fruto cuajado' }]
const BAGGIOLINI_VID: Estado[] = [{ k: 'A', n: 'A · Yemas cerradas' }, { k: 'B', n: 'B · Yema algodonosa' }, { k: 'C', n: 'C · Punta verde' }, { k: 'D', n: 'D · Hojas pequeñas' }, { k: 'E', n: 'E · Hojas desplegadas' }, { k: 'F', n: 'F · Racimos visibles' }, { k: 'G', n: 'G · Racimos separados' }, { k: 'H', n: 'H · Botones florales separados' }, { k: 'I', n: 'I · Floración' }, { k: 'J', n: 'J · Fruto cuajado' }, { k: 'K', n: 'K · Baya tamaño guisante' }, { k: 'L', n: 'L · Racimo cerrado' }, { k: 'M', n: 'M · Envero' }, { k: 'N', n: 'N · Maduración' }, { k: 'O', n: 'O · Agostamiento' }, { k: 'cos', n: 'Cosecha' }, { k: 'hoja', n: 'Caída de hojas' }]
const BBCH_OLIVO: Estado[] = [{ k: '01', n: '01 · Yemas en reposo' }, { k: '07', n: '07 · Brotación' }, { k: '15', n: '15 · Hojas desplegadas' }, { k: '51', n: '51 · Racimos florales visibles' }, { k: '55', n: '55 · Racimo floral expandido' }, { k: '61', n: '61 · Inicio de floración' }, { k: '65', n: '65 · Plena floración' }, { k: '68', n: '68 · Caída de pétalos' }, { k: '71', n: '71 · Fruto cuajado' }, { k: '75', n: '75 · Fruto al 50 % del tamaño' }, { k: '79', n: '79 · Fruto de tamaño final' }, { k: '81', n: '81 · Envero' }, { k: '85', n: '85 · Color típico' }, { k: '89', n: '89 · Fruto maduro (cosecha)' }]
const GENERAL: Estado[] = [{ k: 'rep', n: 'Reposo' }, { k: 'bro', n: 'Brotación' }, { k: 'flo', n: 'Floración' }, { k: 'cua', n: 'Cuaje' }, ...FINAL_FRUTAL]

/** Escala de estados fenológicos de cada cultivo (de la más temprana a la más tardía) y de dónde sale. */
export function escalaDe(esp: string): { escala: string; estados: Estado[] } {
  if (esp === 'vid') return { escala: 'Baggiolini', estados: BAGGIOLINI_VID }
  if (['durazno', 'nectarina', 'damasco'].includes(esp)) return { escala: 'Baggiolini', estados: [...BAGGIOLINI_DURAZNO, ...FINAL_FRUTAL] }
  if (['ciruela', 'cereza'].includes(esp)) return { escala: 'Baggiolini', estados: [...BAGGIOLINI_CIRUELA, ...FINAL_FRUTAL] }
  if (esp === 'almendro') return { escala: 'Felipe', estados: [...FELIPE_ALMENDRO, ...FINAL_FRUTAL] }
  if (POMACEAS.includes(esp)) return { escala: 'Fleckinger', estados: [...FLECKINGER, ...FINAL_FRUTAL] }
  if (esp === 'olivo') return { escala: 'BBCH', estados: BBCH_OLIVO }
  return { escala: 'general', estados: GENERAL }
}
export const nombreEstado = (esp: string, k: string) => escalaDe(esp).estados.find((e) => e.k === k)?.n ?? k

export interface FenActual { fecha: string; esp: string; est: string; et: string; monId: string }
/** Último estado fenológico cargado para cada cuadro (cargar "toda la finca" vale para todos los cuadros de ese cultivo). */
export function fenologiaActual(cuadros: Row<Cuadro>[], mons: Row<Monitoreo>[]): Record<string, FenActual> {
  const out: Record<string, FenActual> = {}
  for (const m of [...mons].sort(ordFecha)) for (const fe of m.f.fen ?? []) {
    const ids = fe.cuadros?.length ? fe.cuadros : cuadros.filter((c) => c.f.finca_id === m.f.cu && c.f.esp === fe.esp).map((c) => c.id)
    for (const id of ids) out[id] = { fecha: m.f.fecha, esp: fe.esp, est: fe.est, et: fe.et, monId: m.id }
  }
  return out
}

// ---------------------------------------------------------------------------- Registro

/** Lo que tiene un monitoreo, en una línea: "2 trampas · 1 observación · fenología". */
export function resumenMonitoreo(m: Pick<Monitoreo, 'lect' | 'obs' | 'fen'>): string {
  const p = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`
  return [m.lect?.length && p(m.lect.length, 'trampa', 'trampas'), m.obs?.length && p(m.obs.length, 'observación', 'observaciones'), m.fen?.length && 'fenología'].filter(Boolean).join(' · ') || 'Sin datos'
}
/** Ítems listos para guardar: las lecturas llevan una copia de la trampa (si después se quita, el registro no cambia). */
export function lecturasDeForm(xs: { t: string; n: string; cap: boolean; piso: boolean }[], trampas: Record<string, Trampa>): LecturaTrampa[] {
  return xs.filter((x) => x.n.trim() !== '').map((x) => {
    const t = trampas[x.t]
    return { t: x.t, n: numero(x.n) ?? 0, ...(x.cap ? { cap: true } : {}), ...(x.piso ? { piso: true } : {}), ...(t ? { g: { n: t.n, plaga: t.plaga, ...(t.pn ? { pn: t.pn } : {}), umbral: t.umbral ?? null } } : {}) }
  })
}
export function validarLecturas(xs: { n: string }[]): string | null {
  for (const x of xs) { if (!x.n.trim()) continue; const v = numero(x.n); if (v === undefined || !Number.isInteger(v) || v < 0 || v > 5000) return 'Revisá las capturas: números enteros desde 0.' }
  return null
}
export const fenDeForm = (xs: { esp: string; est: string; cuadros: string[] }[]): FenFinca[] =>
  xs.filter((x) => x.est).map((x) => ({ esp: x.esp, est: x.est, et: nombreEstado(x.esp, x.est), cuadros: x.cuadros }))

/** Avisos para Inicio: trampas que pasaron el umbral en la última semana, cápsulas vencidas y pisos llenos. */
export interface AvisoTrampa { k: 'warn' | 'info'; fincaId: string; t: string; s: string }
export function avisosTrampas(trampas: Row<Trampa>[], mons: Row<Monitoreo>[], hoy: string, nombreFinca: (id: string) => string): AvisoTrampa[] {
  const out: AvisoTrampa[] = []
  for (const t of trampas.filter((x) => x.f.activa !== false)) {
    const e = estadoTrampa(t, mons, hoy), pl = nombrePlaga(t.f.plaga, t.f.pn), fin = nombreFinca(t.f.finca_id)
    if (e.supera && e.ultima && diffDays(e.ultima.fecha, hoy) <= 7) out.push({ k: 'warn', fincaId: t.f.finca_id, t: `${pl} pasó el umbral en ${fin}`, s: `Trampa ${t.f.n}: ${String(e.ultima.sem).replace('.', ',')} por semana (umbral ${String(e.umbral).replace('.', ',')})` })
    if (e.capVencida) out.push({ k: 'info', fincaId: t.f.finca_id, t: `Cambiá la cápsula de la trampa ${t.f.n}`, s: `${pl} · ${fin}` })
    else if (e.pisoLleno) out.push({ k: 'info', fincaId: t.f.finca_id, t: `Cambiá el piso de la trampa ${t.f.n}`, s: `${e.enPiso} polillas pegadas · ${fin}` })
  }
  return out
}
