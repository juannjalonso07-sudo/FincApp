import type { Cuadro } from './types'

/** Reglas para armar la grilla de cuadros a gusto: no todas las fincas son un rectángulo de cuadros iguales. */
type Pos = { i: number; j: number }
type Q = { id: string; f: Pick<Cuadro, 'i' | 'j'> & Partial<Pick<Cuadro, 'nom'>> }

export const MAX_CUADROS = 300
export const MAX_COLS = 12

/** Número del cuadro para mostrar: se cuenta por filas, de izquierda a derecha, empezando en 1. */
export const nroCuadro = (c: Pos, cols: number) => c.j * cols + c.i + 1

/** Cómo se llama el cuadro: el nombre que le puso el productor o "Cuadro N". */
export const etiquetaCuadro = (c: Pos & { nom?: string }, cols: number) => (c.nom?.trim() ? c.nom.trim() : `Cuadro ${nroCuadro(c, cols)}`)

/** `n` lugares para cuadros nuevos: primero los huecos que quedaron, después filas nuevas abajo. */
export function lugaresLibres(ocupados: Pos[], cols: number, n: number): Pos[] {
  const usado = new Set(ocupados.map((p) => `${p.i},${p.j}`)), out: Pos[] = []
  for (let k = 0; out.length < n; k++) { const p = { i: k % cols, j: Math.floor(k / cols) }; if (!usado.has(`${p.i},${p.j}`)) out.push(p) }
  return out
}

/** Filas que hacen falta para mostrar todos los cuadros. */
export const filasNecesarias = (qs: Pos[]) => qs.reduce((m, p) => Math.max(m, p.j + 1), 0)

/** Cambia cuántos cuadros entran por fila: los reacomoda en el mismo orden y cierra los huecos. */
export function reacomodar(qs: Q[], cols: number): { id: string; i: number; j: number }[] {
  return [...qs].sort((a, b) => a.f.j - b.f.j || a.f.i - b.f.i).map((q, k) => ({ id: q.id, i: k % cols, j: Math.floor(k / cols) }))
}

/** Mueve un cuadro un lugar. Si ahí hay otro, se intercambian. No sale de la grilla por izquierda, derecha ni arriba; hacia abajo agrega una fila. */
export function mover(qs: Q[], id: string, di: number, dj: number, cols: number): { id: string; i: number; j: number }[] {
  const q = qs.find((x) => x.id === id); if (!q) return []
  const i = q.f.i + di, j = q.f.j + dj
  if (i < 0 || i >= cols || j < 0) return []
  const otro = qs.find((x) => x.f.i === i && x.f.j === j)
  return [{ id, i, j }, ...(otro ? [{ id: otro.id, i: q.f.i, j: q.f.j }] : [])]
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
export function asignarPlantas(cols: number, rows: number, plantas: PlantaAlta[]): { i: number; j: number; esp: string; var: string }[] {
  const ns = repartirCuadros(cols * rows, plantas.map((p) => p.n)), out: { i: number; j: number; esp: string; var: string }[] = []
  let p = 0, usados = 0
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    while (p < plantas.length - 1 && usados >= ns[p]) { p++; usados = 0 }
    out.push({ i, j, esp: plantas[p].esp, var: plantas[p].var.trim() }); usados++
  }
  return out
}
