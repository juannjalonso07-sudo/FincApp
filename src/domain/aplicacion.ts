import { haNeta } from './cuadros'
import type { Row } from './carencia'
import { cuadrosDeCura } from './carencia'
import type { ClimaCura, Cuadro, Curacion, Finca } from './types'

/** Datos de cómo se hizo la aplicación, que piden el cuaderno de campo de las BPA obligatorias (SENASA) y GlobalG.A.P. */
export const DIRECCIONES = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] as const
export const CIELOS = ['Soleado', 'Parcialmente nublado', 'Nublado', 'Llovizna'] as const
/** Sugerencias para la máquina (se puede escribir cualquier otra). */
export const MAQUINAS = ['Pulverizadora hidroneumática (turbina)', 'Pulverizadora de barra', 'Mochila manual', 'Mochila motorizada', 'Pistola / lanza', 'Aplicación aérea', 'Por riego (quimigación)'] as const

/** Número escrito por el usuario ("1.200", "12,5") o undefined si está vacío o no es válido. */
export function numero(s: string): number | undefined {
  const t = s.trim().replace(/\s/g, ''); if (!t) return undefined
  const n = Number(/,/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) ? n : undefined
}

export interface FormAplicacion { hora: string; apl: string; resp: string; receta: string; maq: string; caldo: string; viento: string; dir: string; temp: string; hum: string; cielo: string }
export const FORM_VACIO: FormAplicacion = { hora: '', apl: '', resp: '', receta: '', maq: '', caldo: '', viento: '', dir: '', temp: '', hum: '', cielo: '' }

/** Error para mostrar si un número está fuera de rango; null si está todo bien (los vacíos se aceptan). */
export function validarAplicacion(f: FormAplicacion): string | null {
  const chk = (v: string, nombre: string, min: number, max: number) => {
    if (!v.trim()) return null
    const n = numero(v); return n === undefined || n < min || n > max ? `Revisá ${nombre}: tiene que ser un número entre ${min} y ${max}.` : null
  }
  if (f.hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.hora)) return 'Revisá la hora (por ejemplo 07:30).'
  return chk(f.caldo, 'el caldo por hectárea', 1, 20000) ?? chk(f.viento, 'el viento', 0, 150) ?? chk(f.temp, 'la temperatura', -20, 55) ?? chk(f.hum, 'la humedad', 0, 100)
}

/** Lo que se guarda en la cura: solo los datos cargados (nada de campos vacíos). */
export function camposAplicacion(f: FormAplicacion): Pick<Curacion, 'hora' | 'apl' | 'resp' | 'receta' | 'maq' | 'caldo' | 'clima'> {
  const t = (s: string) => s.trim().replace(/\s+/g, ' ')
  const clima: ClimaCura = {}
  const viento = numero(f.viento), temp = numero(f.temp), hum = numero(f.hum)
  if (viento !== undefined) clima.viento = viento
  if (f.dir) clima.dir = f.dir
  if (temp !== undefined) clima.temp = temp
  if (hum !== undefined) clima.hum = hum
  if (f.cielo) clima.cielo = f.cielo
  const caldo = numero(f.caldo)
  return {
    ...(f.hora ? { hora: f.hora } : {}), ...(t(f.apl) ? { apl: t(f.apl) } : {}), ...(t(f.resp) ? { resp: t(f.resp) } : {}),
    ...(t(f.receta) ? { receta: t(f.receta) } : {}), ...(t(f.maq) ? { maq: t(f.maq) } : {}), ...(caldo !== undefined ? { caldo } : {}),
    ...(Object.keys(clima).length ? { clima } : {}),
  }
}

/** Lo que se guarda al corregir una cura: además de lo cargado, vacía lo que se borró (un patch no puede sacar un campo). */
export function camposAplicacionCorreccion(f: FormAplicacion): Required<Pick<Curacion, 'hora' | 'apl' | 'resp' | 'receta' | 'maq' | 'caldo' | 'clima'>> {
  return { hora: '', apl: '', resp: '', receta: '', maq: '', caldo: null, clima: {}, ...camposAplicacion(f) }
}

/** Al revés: carga una cura guardada en el formulario (para editarla). */
export function formDeCura(c: Partial<Curacion>): FormAplicacion {
  const s = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))
  return { hora: c.hora ?? '', apl: c.apl ?? '', resp: c.resp ?? '', receta: c.receta ?? '', maq: c.maq ?? '', caldo: s(c.caldo), viento: s(c.clima?.viento), dir: c.clima?.dir ?? '', temp: s(c.clima?.temp), hum: s(c.clima?.hum), cielo: c.clima?.cielo ?? '' }
}

/** Para no escribir lo mismo cada vez: aplicador, responsable, máquina y caldo de la última cura que los tenga. La hora y el clima no se copian. */
export function sugerenciaDeUltima(curas: Row<Curacion>[]): FormAplicacion {
  const orden = [...curas].sort((a, b) => (a.f.fecha < b.f.fecha ? 1 : a.f.fecha > b.f.fecha ? -1 : a.id < b.id ? 1 : -1))
  const de = <K extends 'apl' | 'resp' | 'maq'>(k: K) => orden.find((c) => c.f[k])?.f[k] ?? ''
  const caldo = orden.find((c) => c.f.caldo != null)?.f.caldo
  return { ...FORM_VACIO, apl: de('apl'), resp: de('resp'), maq: de('maq'), caldo: caldo == null ? '' : String(caldo).replace('.', ',') }
}

/** Lo que falta para que la aplicación quede completa en el cuaderno de campo (se avisa, no se exige). */
export function faltanDatos(c: Partial<Curacion>): string[] {
  const f: string[] = []
  if (!c.apl) f.push('quién aplicó')
  if (!c.maq) f.push('la máquina')
  if (c.caldo == null) f.push('el caldo por hectárea')
  if (!c.clima || (c.clima.viento === undefined && !c.clima.cielo && c.clima.temp === undefined)) f.push('el clima')
  return f
}

/** "Viento 8 km/h del SO · 22 °C · HR 55 % · Soleado" */
export function climaTexto(c?: ClimaCura): string {
  if (!c) return ''
  const n = (x: number) => String(x).replace('.', ',')
  return [c.viento !== undefined ? `Viento ${n(c.viento)} km/h${c.dir ? ` del ${c.dir}` : ''}` : c.dir ? `Viento del ${c.dir}` : '', c.temp !== undefined ? `${n(c.temp)} °C` : '', c.hum !== undefined ? `HR ${n(c.hum)} %` : '', c.cielo ?? ''].filter(Boolean).join(' · ')
}

/** Hectáreas tratadas en una finca: la suma de los cuadros elegidos o, si fue la finca entera, sus hectáreas (o la suma de sus cuadros). */
export function haTratadas(c: Curacion, fincaId: string, fincas: Row<Finca>[], cuadros: Row<Cuadro>[]): number | undefined {
  const sel = cuadrosDeCura(c, fincaId)
  const sum = (ids: string[]) => ids.reduce((a, id) => { const q = cuadros.find((x) => x.id === id); return a + (q ? haNeta(q.f) : 0) }, 0)   // superficie neta: lo plantado
  if (sel) { const h = sum(sel); return h > 0 ? h : undefined }
  const fha = fincas.find((f) => f.id === fincaId)?.f.ha
  if (fha && fha > 0) return fha
  const h = sum(cuadros.filter((q) => q.f.finca_id === fincaId && !q.f.tipo).map((q) => q.id)); return h > 0 ? h : undefined
}
