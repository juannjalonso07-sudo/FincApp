import { libreDe, type Row } from './carencia'
import { addDays, todayISO } from './dates'
import { RUT_DIAS_AVISO } from './finca'
import { esParaMi } from './tareas'
import type { Curacion, Finca, Producto, Tarea } from './types'

/**
 * Avisos al celular (notificaciones locales): qué avisar y cuándo, a partir de los datos que ya están en el equipo.
 * Todo se calcula sin internet y se programa en el propio celular: no hay servidor de por medio ni costo.
 * Se vuelve a calcular cada vez que se abre la app o cambian los datos, así una tarea marcada como hecha
 * o una cura nueva corrigen los avisos ya programados.
 */
export type TipoAviso = 'helada' | 'carencia' | 'tareas' | 'rut' | 'version'
export const TIPOS_AVISO: { k: TipoAviso; t: string; s: string }[] = [
  { k: 'helada', t: 'Heladas', s: 'La noche anterior, si el pronóstico da mínima de 2 °C o menos.' },
  { k: 'carencia', t: 'Fin de carencia', s: 'A las 7, el día que una finca queda libre para cosechar.' },
  { k: 'tareas', t: 'Tareas', s: 'A las 8, tus tareas del día y las que quedaron atrasadas. Y enseguida, cuando alguien te asigna una.' },
  { k: 'rut', t: 'Vencimiento del RUT', s: 'A las 9, un mes y una semana antes de que venza el RUT de una finca, y el día que vence.' },
  { k: 'version', t: 'Versión nueva', s: 'Cuando hay que bajar e instalar la app de nuevo.' },
]
export type PrefAvisos = { on: boolean } & Record<TipoAviso, boolean>
export const PREF_INICIAL: PrefAvisos = { on: false, helada: true, carencia: true, tareas: true, rut: true, version: true }

/** Un aviso a mostrar en un momento dado. `clave` lo identifica entre corridas (para no repetirlo). */
export interface AvisoCel { clave: string; tipo: TipoAviso; titulo: string; cuerpo: string; at: number; ir: string; fincaId?: string; tarde?: boolean }

/** Pronóstico por día (el mismo que guarda la pantalla Clima). */
export interface DiasClima { time: string[]; tmin: number[] }

export interface DatosAvisos {
  fincas: Row<Finca>[]; curas: Row<Curacion>[]; prods: Record<string, Producto>; tareas: Row<Tarea>[]
  clima: DiasClima | null
  /** Usuario de este equipo: las tareas asignadas a otra persona del equipo no se le avisan. */
  yo?: string | null
  /** Versión que hay que instalar a mano (el .apk cambió por dentro). */
  apk?: string | null
}

export const HORA = { helada: 20, carencia: 7, tareas: 8, rut: 9 }
/** Hasta cuántos días adelante se programa (el celular vuelve a programar cada vez que se abre la app). */
export const DIAS_ADELANTE = 30
/** Avisos de helada: el pronóstico más allá de 3 días cambia mucho. */
export const DIAS_HELADA = 3
export const MAX_AVISOS = 60

/** Instante local de una fecha ISO a una hora dada. */
export const alas = (fecha: string, hora: number) => { const [y, m, d] = fecha.split('-').map(Number); return new Date(y, m - 1, d, hora, 0, 0, 0).getTime() }
const pl = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const corto = (s: string, n = 60) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/**
 * Lista de avisos de hoy en adelante. Los que ya pasaron se descartan, salvo los marcados `tarde`
 * (helada de esta noche o versión nueva): esos conviene mostrarlos igual, una sola vez.
 */
export function planAvisos(d: DatosAvisos, pref: PrefAvisos, ahora = Date.now()): AvisoCel[] {
  if (!pref.on) return []
  const out: AvisoCel[] = [], hoy = todayISO(new Date(ahora)), manana = addDays(hoy, 1)

  if (pref.helada && d.clima) {
    for (let i = 0; i < d.clima.time.length; i++) {
      const dia = d.clima.time[i], mn = d.clima.tmin[i]
      if (dia <= hoy || dia > addDays(hoy, DIAS_HELADA) || !Number.isFinite(mn) || mn > 2) continue
      const fuerte = mn <= 0, cuando = dia === manana ? 'mañana' : 'el ' + ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(alas(dia, 12)).getDay()]
      out.push({ clave: `helada:${dia}`, tipo: 'helada', at: alas(addDays(dia, -1), HORA.helada), ir: 'inicio', tarde: dia === manana,
        titulo: fuerte ? `Helada ${cuando}` : `Riesgo de helada ${cuando}`,
        cuerpo: `Mínima de ${Math.round(mn)} °C.${fuerte ? ' Si hay flor o fruto chico, preparate para protegerlos.' : ''}` })
    }
  }

  if (pref.carencia) {
    for (const f of d.fincas) {
      const L = libreDe(f.id, f.f.dest, d.curas, d.prods)
      if (!L || L.fecha <= hoy || L.fecha > addDays(hoy, DIAS_ADELANTE)) continue
      out.push({ clave: `carencia:${f.id}:${L.fecha}`, tipo: 'carencia', at: alas(L.fecha, HORA.carencia), ir: 'cosecha', fincaId: f.id,
        titulo: `${f.f.n} ya se puede cosechar`, cuerpo: `Hoy terminó la carencia de ${L.producto}.` })
    }
  }

  if (pref.tareas) {
    const abiertas = d.tareas.filter((t) => !t.f.hecha && esParaMi(t.f, d.yo))
    // Recién asignada por otra persona: se avisa enseguida, una sola vez.
    if (d.yo) for (const t of abiertas) if (t.f.resp?.u === d.yo && t.f.asig && t.f.asig !== d.yo && t.f.fecha >= hoy)
      out.push({ clave: `asignada:${t.id}:${d.yo}`, tipo: 'tareas', at: ahora, ir: 'tareas', tarde: true, titulo: `Te asignaron una tarea: ${corto(t.f.t)}`,
        cuerpo: t.f.fecha === hoy ? 'Es para hoy.' : `Para el ${Number(t.f.fecha.slice(8))}/${Number(t.f.fecha.slice(5, 7))}.` })
    const porDia = new Map<string, Row<Tarea>[]>()
    for (const t of abiertas) if (t.f.fecha >= hoy && t.f.fecha <= addDays(hoy, DIAS_ADELANTE)) porDia.set(t.f.fecha, [...(porDia.get(t.f.fecha) ?? []), t])
    for (const [dia, ts] of porDia) {
      const nombres = ts.map((t) => corto(t.f.t))
      out.push({ clave: `tareas:${dia}:${ts.map((t) => t.id).sort().join(',')}`, tipo: 'tareas', at: alas(dia, HORA.tareas), ir: 'tareas',
        titulo: ts.length === 1 ? `Para hoy: ${nombres[0]}` : `${pl(ts.length, 'tarea', 'tareas')} para hoy`,
        cuerpo: ts.length === 1 ? 'Tarea de hoy. Marcala como hecha en Tareas.' : nombres.slice(0, 3).join(' · ') + (ts.length > 3 ? '…' : '') })
    }
    // Mañana a la mañana: lo que para entonces esté vencido (incluye las de hoy que no se marquen). Una sola vez por día.
    const vencidas = abiertas.filter((t) => t.f.fecha < manana)
    if (vencidas.length) out.push({ clave: `vencidas:${manana}`, tipo: 'tareas', at: alas(manana, HORA.tareas), ir: 'tareas',
      titulo: vencidas.length === 1 ? `Tarea vencida: ${corto(vencidas[0].f.t)}` : `${pl(vencidas.length, 'tarea vencida', 'tareas vencidas')}`,
      cuerpo: vencidas.length === 1 ? 'Ya pasó la fecha. Si la hiciste, marcala en Tareas.' : vencidas.slice(0, 3).map((t) => corto(t.f.t, 40)).join(' · ') + (vencidas.length > 3 ? '…' : '') })
  }

  if (pref.rut) {
    for (const f of d.fincas) {
      const vto = f.f.rutVto; if (!vto || !/^\d{4}-\d{2}-\d{2}$/.test(vto)) continue
      for (const dias of RUT_DIAS_AVISO) {
        const dia = addDays(vto, -dias); if (dia < hoy || dia > addDays(hoy, DIAS_ADELANTE)) continue
        out.push({ clave: `rut:${f.id}:${vto}:${dias}`, tipo: 'rut', at: alas(dia, HORA.rut), ir: 'fincas', fincaId: f.id,
          titulo: dias === 0 ? `Hoy vence el RUT de ${f.f.n}` : `El RUT de ${f.f.n} vence en ${pl(dias, 'día', 'días')}`,
          cuerpo: dias === 0 ? 'Si ya lo renovaste, cargá la fecha nueva en Fincas.' : 'Conviene empezar la renovación. Cuando la tengas, cargá la fecha nueva en Fincas.' })
      }
      // Ya vencido: se avisa una sola vez, aunque se haya cargado tarde.
      if (vto < hoy) out.push({ clave: `rut:${f.id}:${vto}:vencido`, tipo: 'rut', at: alas(hoy, HORA.rut), ir: 'fincas', fincaId: f.id, tarde: true,
        titulo: `Venció el RUT de ${f.f.n}`, cuerpo: 'Renovalo y cargá la fecha nueva en Fincas.' })
    }
  }

  if (pref.version && d.apk) out.push({ clave: `version:${d.apk}`, tipo: 'version', at: ahora, ir: 'inicio', tarde: true,
    titulo: `Hay una versión nueva de FincApp (${d.apk})`, cuerpo: 'Abrí la app y tocá “Descargar e instalar”. Tus datos no se pierden.' })

  return out.filter((a) => a.at > ahora || a.tarde).sort((a, b) => a.at - b.at).slice(0, MAX_AVISOS)
}

/** Id numérico estable para Android (entero de 31 bits, distinto de 0) a partir de la clave. */
export function idDeClave(clave: string): number {
  let h = 2166136261
  for (let i = 0; i < clave.length; i++) { h ^= clave.charCodeAt(i); h = Math.imul(h, 16777619) }
  return (h >>> 1) || 1
}

/**
 * Qué hacer con el plan, sabiendo qué se programó antes y qué ya se mostró.
 * - `programar`: avisos futuros (se reemplazan todos los anteriores).
 * - `ahora`: avisos `tarde` que hay que mostrar ya porque nunca salieron.
 * - `enviados`: registro actualizado (lo programado antes cuya hora ya pasó cuenta como mostrado). Se olvida a los 15 días.
 */
export function repartir(plan: AvisoCel[], antes: Record<string, number>, enviados: Record<string, number>, ahora = Date.now()) {
  const env: Record<string, number> = {}
  for (const [k, t] of Object.entries(enviados)) if (ahora - t < 15 * 864e5) env[k] = t
  for (const [k, t] of Object.entries(antes)) if (t <= ahora && !(k in env)) env[k] = t
  const programar: AvisoCel[] = [], ya: AvisoCel[] = []
  for (const a of plan) {
    if (a.clave in env) continue
    if (a.at > ahora) programar.push(a)
    else if (a.tarde) { ya.push(a); env[a.clave] = ahora }
  }
  return { programar, ahora: ya, enviados: env }
}
