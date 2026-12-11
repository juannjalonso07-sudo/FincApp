import type { Cuadro } from './types'

/** Reglas para armar la grilla de cuadros a gusto: no todas las fincas son un rectángulo de cuadros iguales. */
type Pos = { i: number; j: number }
/** Lugar en la grilla con su tamaño: `w` casillas de ancho y `h` de largo (1 si no se cargó). */
type Area = Pos & { w?: number; h?: number }
type Q = { id: string; f: Pick<Cuadro, 'i' | 'j'> & Partial<Pick<Cuadro, 'nom' | 'w' | 'h'>> }

export const MAX_TAM = 6
export const anchoDe = (a: { w?: number }) => Math.max(1, Math.min(MAX_TAM, Math.round(a.w ?? 1)))
export const largoDe = (a: { h?: number }) => Math.max(1, Math.min(MAX_TAM, Math.round(a.h ?? 1)))
/** Casillas que ocupa un cuadro o elemento. */
export function casillas(a: Area): string[] { const out: string[] = []; for (let y = 0; y < largoDe(a); y++) for (let x = 0; x < anchoDe(a); x++) out.push(`${a.i + x},${a.j + y}`); return out }
const ocupadas = (qs: Area[]) => new Set(qs.flatMap(casillas))
/** ¿Entra un área de w×h en (i, j) sin salirse de la grilla ni pisar a otro? `sin`: el que se está moviendo o agrandando. */
export function entra(qs: Q[], a: Area, cols: number, sin?: string): boolean {
  if (a.i < 0 || a.j < 0 || a.i + anchoDe(a) > cols) return false
  const usado = ocupadas(qs.filter((q) => q.id !== sin).map((q) => q.f))
  return casillas(a).every((k) => !usado.has(k))
}
/** Primer lugar libre (por filas) donde entra un área de w×h. */
export function lugarPara(qs: Q[], w: number, h: number, cols: number): Pos {
  const ww = Math.min(w, cols)
  for (let k = 0; ; k++) { const p = { i: k % cols, j: Math.floor(k / cols) }; if (entra(qs, { ...p, w: ww, h }, cols)) return p }
}

/** Elementos del plano que no son cultivo: se dibujan en la grilla pero no cuentan como cuadros (ni curas, ni cosechas, ni hectáreas). */
export const ELEMENTOS = { entrada: 'Entrada', pasillo: 'Pasillo o callejón', bomba: 'Bomba de agua', pileta: 'Pileta de riego', acequia: 'Acequia', cortina: 'Cortina de álamos', galpon: 'Galpón', casa: 'Casa', otro: 'Otro' } as const
export type TipoElemento = keyof typeof ELEMENTOS
/** Ícono de cada elemento (de src/ui/icons.tsx). */
export const ICONO_ELEMENTO: Record<TipoElemento, string> = { entrada: 'porton', pasillo: 'mapa', bomba: 'pozo', pileta: 'represa', acequia: 'riego', cortina: 'fincas', galpon: 'galpon', casa: 'casa', otro: 'otro' }
/** Tamaño con el que se agrega cada elemento: los largos ocupan toda la fila. */
export const tamanoInicial = (t: TipoElemento, cols: number) => (['pasillo', 'acequia', 'cortina'].includes(t) ? { w: Math.min(cols, MAX_TAM), h: 1 } : { w: 1, h: 1 })
export const esCultivo = (c: { tipo?: string }) => !c.tipo

/** Formas para que el plano se parezca a la finca real: rectangular, con una esquina cortada o redondeada. */
export const FORMAS = { rect: 'Rectangular', 'corte-ia': 'Esquina cortada ◸', 'corte-da': 'Esquina cortada ◹', 'corte-ib': 'Esquina cortada ◺', 'corte-db': 'Esquina cortada ◿', redonda: 'Redondeada' } as const
export type Forma = keyof typeof FORMAS

export const MAX_CUADROS = 300
export const MAX_COLS = 12

/** Número del cuadro para mostrar: se cuenta por filas, de izquierda a derecha, empezando en 1. */
export const nroCuadro = (c: Pos, cols: number) => c.j * cols + c.i + 1

/** Cómo se llama el cuadro: el nombre que le puso el productor o "Cuadro N". */
export const etiquetaCuadro = (c: Pos & { nom?: string }, cols: number) => (c.nom?.trim() ? c.nom.trim() : `Cuadro ${nroCuadro(c, cols)}`)

/** `n` lugares para cuadros nuevos: primero los huecos que quedaron, después filas nuevas abajo. */
export function lugaresLibres(ocupados: Area[], cols: number, n: number): Pos[] {
  const usado = ocupadas(ocupados), out: Pos[] = []
  for (let k = 0; out.length < n; k++) { const p = { i: k % cols, j: Math.floor(k / cols) }; if (!usado.has(`${p.i},${p.j}`)) out.push(p) }
  return out
}

/** Filas que hacen falta para mostrar todos los cuadros. */
export const filasNecesarias = (qs: Area[]) => qs.reduce((m, p) => Math.max(m, p.j + largoDe(p)), 0)

/** Cambia cuántos cuadros entran por fila: los reacomoda en el mismo orden y cierra los huecos. */
/** Los más anchos que la fila nueva se achican para entrar (`w`). */
export function reacomodar(qs: Q[], cols: number): { id: string; i: number; j: number; w?: number }[] {
  const puestos: Q[] = [], out: { id: string; i: number; j: number; w?: number }[] = []
  for (const q of [...qs].sort((a, b) => a.f.j - b.f.j || a.f.i - b.f.i)) {
    const w = Math.min(anchoDe(q.f), cols), p = lugarPara(puestos, w, largoDe(q.f), cols)
    puestos.push({ id: q.id, f: { ...p, w, h: largoDe(q.f) } }); out.push({ id: q.id, ...p, ...(w !== anchoDe(q.f) ? { w } : {}) })
  }
  return out
}

/** Mueve un cuadro un lugar. Si ahí hay otro, se intercambian. No sale de la grilla por izquierda, derecha ni arriba; hacia abajo agrega una fila. */
export function mover(qs: Q[], id: string, di: number, dj: number, cols: number): { id: string; i: number; j: number }[] {
  const q = qs.find((x) => x.id === id); if (!q) return []
  const i = q.f.i + di, j = q.f.j + dj, a = { i, j, w: anchoDe(q.f), h: largoDe(q.f) }
  if (i < 0 || i + a.w > cols || j < 0) return []
  if (entra(qs, a, cols, id)) return [{ id, i, j }]
  // Si hay otro cuadro del mismo tamaño justo ahí, se intercambian.
  const otro = qs.find((x) => x.id !== id && x.f.i === i && x.f.j === j && anchoDe(x.f) === a.w && largoDe(x.f) === a.h)
  if (!otro) return []
  const resto = qs.filter((x) => x.id !== id && x.id !== otro.id)
  return entra(resto, a, cols) && entra(resto, { ...q.f }, cols) ? [{ id, i, j }, { id: otro.id, i: q.f.i, j: q.f.j }] : []
}

/** Valida el alta de varios cuadros juntos ("Añadir 15 cuadros de ciruela"). */
export function validarAlta(cantidad: number, ha: number, yaHay: number): string | null {
  if (!Number.isInteger(cantidad) || cantidad < 1) return 'Indicá cuántos cuadros querés agregar (1 o más).'
  if (yaHay + cantidad > MAX_CUADROS) return `Una finca puede tener hasta ${MAX_CUADROS} cuadros. Ya tiene ${yaHay}.`
  if (!(ha > 0) || ha >= 10000) return 'Indicá las hectáreas de cada cuadro (mayor que 0).'
  return null
}

/** Un cultivo elegido al crear la finca: especie, variedad (puede ir vacía) y cuántos cuadros lleva (null = repartir solo). */
export interface PlantaAlta { esp: string; var: string; n: number | null }
/** Cuántos cuadros le tocan a cada cultivo: los que tienen número fijo lo respetan y el resto se reparte parejo
 *  entre los demás (los primeros reciben uno más si no da justo). */
export function repartirCuadros(total: number, fijos: (number | null)[]): number[] {
  const libres = fijos.filter((n) => n === null).length, resto = Math.max(0, total - fijos.reduce<number>((s, n) => s + (n ?? 0), 0))
  let k = 0
  return fijos.map((n) => n ?? Math.floor(resto / libres) + (k++ < resto % libres ? 1 : 0))
}
/** Error para mostrar si los cuadros por cultivo no cierran con el total de la grilla, o null si está bien. */
export function validarReparto(total: number, plantas: PlantaAlta[]): string | null {
  if (!plantas.length) return 'Elegí al menos un cultivo.'
  const ns = repartirCuadros(total, plantas.map((p) => p.n))
  if (ns.some((n) => !Number.isInteger(n) || n < 1)) return 'Cada cultivo tiene que tener al menos 1 cuadro.'
  const suma = ns.reduce((s, n) => s + n, 0)
  if (suma !== total) return `Los cuadros por cultivo suman ${suma} y la finca tiene ${total}. Ajustá los números.`
  return null
}
/** Qué cultivo y variedad va en cada cuadro, recorriendo la grilla por filas (los de un mismo cultivo quedan juntos). */
/** `k`: a qué cultivo del formulario corresponde cada cuadro (para copiarle año, conducción, marco…). */
export function asignarPlantas(cols: number, rows: number, plantas: PlantaAlta[]): { i: number; j: number; esp: string; var: string; k: number }[] {
  const ns = repartirCuadros(cols * rows, plantas.map((p) => p.n)), out: { i: number; j: number; esp: string; var: string; k: number }[] = []
  let p = 0, usados = 0
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    while (p < plantas.length - 1 && usados >= ns[p]) { p++; usados = 0 }
    out.push({ i, j, esp: plantas[p].esp, var: plantas[p].var.trim(), k: p }); usados++
  }
  return out
}

/** Cambiar el tamaño de un cuadro o elemento: devuelve un error para mostrar, o null si entra. */
export function validarTamano(qs: Q[], id: string, w: number, h: number, cols: number): string | null {
  const q = qs.find((x) => x.id === id); if (!q) return 'Ese cuadro ya no está.'
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > MAX_TAM || h > MAX_TAM) return `El tamaño va de 1 a ${MAX_TAM} casillas.`
  if (q.f.i + w > cols) return `No entra: la grilla tiene ${cols} casillas por fila. Movelo a la izquierda o agregá casillas por fila en “Organizar cuadros”.`
  if (!entra(qs, { i: q.f.i, j: q.f.j, w, h }, cols, id)) return 'Choca con otro cuadro. Movelo o achicá el de al lado primero.'
  return null
}

/** Qué datos del cuadro faltan cargar, en palabras del productor (para la lista "Datos de los cuadros"). */
export function faltanDatos(c: { var?: string; hil?: number | null; dh?: number | null; dp?: number | null; dens?: number | null; cond?: string; tplan?: string }): string[] {
  const out: string[] = []
  if (!c.var?.trim()) out.push('variedad')
  if (!c.cond?.trim()) out.push('conducción')
  if (!c.tplan?.trim()) out.push('tipo de plantación')
  if (!c.hil) out.push('hileras')
  if (!c.dh) out.push('distancia entre hileras')
  if (!c.dens && !(c.dh && c.dp)) out.push('plantas por ha')
  return out
}

/** Superficie neta del cuadro: lo plantado, sin callejones, cabeceras ni acequias. Si no se cargó (o no tiene sentido), es la bruta. */
export function haNeta(c: { ha: number; han?: number | null }): number {
  const b = Number(c.ha) || 0, n = Number(c.han)
  return n > 0 && (b <= 0 || n <= b) ? n : b
}
/** Error al cargar la superficie neta, o null si está bien. Vacío = no se sabe (se usa la bruta). */
export function validarHaNeta(neta: number | null, bruta: number): string | null {
  if (neta === null) return null
  if (!Number.isFinite(neta) || neta <= 0) return 'La superficie neta tiene que ser un número mayor que 0.'
  if (bruta > 0 && neta > bruta) return 'La superficie neta no puede ser mayor que la bruta (la neta es lo plantado, sin callejones ni cabeceras).'
  return null
}


/** "Medida por Agrim. Gómez el 11/12/2026: 2,1 ha brutas, 1,9 netas". `med` lo pone el Agrimensor al certificar (ver can.certificarMedicion). */
export function textoMedicion(c: Pick<Cuadro, 'ha' | 'han' | 'med'>): string {
  if (!c.med) return ''
  const [y, m, d] = c.med.f.split('-'), coma = (n: number) => String(n).replace('.', ',')
  return `Medida por ${c.med.n} el ${d}/${m}/${y}: ${coma(c.ha)} ha brutas${c.han != null && c.han !== c.ha ? `, ${coma(c.han)} netas` : ''}.`
}
