import type { Role } from '../plans/plans'
import { isISO } from './dates'
import type { Responsable, Tarea } from './types'

/** Alguien del equipo, como lo devuelve `org_miembros` (más el nombre para mostrar). */
export interface Miembro { u: string; n: string; rol: Role }

/** Nombre para mostrar: el que cargó al registrarse o, si no, la parte de antes de la @ del correo. */
export function nombreMiembro(nombre: string | null | undefined, email: string | null | undefined): string {
  const n = nombre?.trim(); if (n) return n
  const e = email?.trim(); return e ? e.split('@')[0] : 'Sin nombre'
}

/** Datos del formulario de una tarea. `resp`: id de un miembro, `otro:` + nombre suelto, o vacío. */
export interface FormTarea { t: string; fecha: string; cu: string; cuadros: string[]; resp: string; foto?: string; nota: string }

export function validarTarea(f: FormTarea): string | null {
  if (f.t.trim().length < 3) return 'Escribí qué hay que hacer (al menos 3 letras).'
  if (!isISO(f.fecha)) return 'Elegí una fecha válida.'
  if (f.resp.startsWith('otro:') && f.resp.slice(5).trim().length < 2) return 'Escribí el nombre de quién la tiene que hacer.'
  return null
}

/** De lo elegido en el formulario al responsable guardado. */
export function responsableDe(resp: string, equipo: Miembro[]): Responsable | null {
  if (!resp) return null
  if (resp.startsWith('otro:')) { const n = resp.slice(5).trim(); return n ? { n } : null }
  const m = equipo.find((x) => x.u === resp)
  return { u: resp, n: m?.n ?? 'Alguien del equipo' }
}
/** Al revés: del responsable guardado al valor del formulario. */
export const valorResp = (r: Responsable | null | undefined) => (!r ? '' : r.u ? r.u : `otro:${r.n}`)

/** Campos a guardar a partir del formulario. Si es nueva, todos; si se corrige, solo los que cambiaron (así la foto no viaja de nuevo si no se tocó). */
export function camposTarea(f: FormTarea, equipo: Miembro[], yo: string, antes?: Tarea): Partial<Tarea> {
  const cuadros = f.cu ? [...new Set(f.cuadros)] : []
  const resp = responsableDe(f.resp, equipo)
  const nuevo: Partial<Tarea> = { t: f.t.trim(), fecha: f.fecha, cu: f.cu || null, cuadros, resp, nota: f.nota.trim(), foto: f.foto ?? null }
  if (!antes) {
    const out: Partial<Tarea> = { ...nuevo, hecha: false }
    if (resp?.u) out.asig = yo
    if (!out.foto) delete out.foto
    if (!out.nota) delete out.nota
    return out
  }
  const out: Partial<Tarea> = {}
  const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
  if (nuevo.t !== antes.t) out.t = nuevo.t
  if (nuevo.fecha !== antes.fecha) out.fecha = nuevo.fecha
  if (nuevo.cu !== (antes.cu ?? null)) out.cu = nuevo.cu
  if (!igual(nuevo.cuadros, antes.cuadros ?? [])) out.cuadros = nuevo.cuadros
  if ((nuevo.nota ?? '') !== (antes.nota ?? '')) out.nota = nuevo.nota
  if ((nuevo.foto ?? null) !== (antes.foto ?? null)) out.foto = nuevo.foto ?? null
  if (!igual(resp?.u ?? resp?.n ?? null, antes.resp?.u ?? antes.resp?.n ?? null)) {
    out.resp = resp
    if (resp?.u) out.asig = yo   // se la asignó a otra persona: queda quién lo hizo (para avisarle a la nueva)
  }
  return out
}

/**
 * ¿Esta tarea me la tienen que avisar a mí (`yo`)? Sí, si es para mí o no es de nadie del equipo en particular
 * (sin responsable o con un nombre suelto, que no tiene celular con la app). No, si es de otra persona del equipo.
 */
export const esParaMi = (t: Tarea, yo: string | null | undefined) => !t.resp?.u || !yo || t.resp.u === yo

/** "Para vos", "Pedro" o null. */
export function textoResp(t: Tarea, yo: string | null | undefined): string | null {
  if (!t.resp) return null
  return yo && t.resp.u === yo ? 'Para vos' : t.resp.n
}
