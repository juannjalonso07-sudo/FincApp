import type { Curacion, Receta } from './types'

export type EstadoReceta = 'pendiente' | 'aplicada' | 'vencida' | 'anulada'
interface Row<T> { id: string; f: T }

/** Una receta está aplicada si alguna cura guardó su id en `rec`; vencida si pasó `hasta` sin aplicarse. */
export function estadoReceta(r: Row<Receta>, curas: Row<Curacion>[], hoy: string): EstadoReceta {
  if (curas.some((c) => c.f.rec === r.id)) return 'aplicada'
  if (r.f.anulada) return 'anulada'
  if (r.f.hasta && r.f.hasta < hoy) return 'vencida'
  return 'pendiente'
}

/** Las que falta aplicar, la más vieja primero. */
export const recetasPendientes = (recetas: Row<Receta>[], curas: Row<Curacion>[], hoy: string) =>
  recetas.filter((r) => estadoReceta(r, curas, hoy) === 'pendiente').sort((a, b) => (a.f.fecha < b.f.fecha ? -1 : 1))

/** Cómo queda el responsable técnico en la cura: "Ing. Agr. Ana Pérez, MP 1234". */
export const responsableDeReceta = (r: Receta) => [r.firma.n, r.mat?.trim()].filter(Boolean).join(', ')

/** Lo que falta para firmar una receta, o null si está lista. */
export function validarReceta(r: Partial<Receta>): string | null {
  if (!r.cu) return 'Elegí la finca.'
  if (!r.items?.length) return 'Agregá al menos un producto.'
  if (r.items.some((i) => !(i.dosis > 0))) return 'Revisá las dosis: deben ser números mayores que 0.'
  if (!r.motivo?.trim()) return 'Escribí el motivo (plaga, enfermedad o lo que se busca).'
  if (r.hasta && r.fecha && r.hasta < r.fecha) return 'La fecha límite no puede ser anterior a la de la receta.'
  return null
}
