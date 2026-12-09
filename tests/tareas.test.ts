import { describe, it, expect } from 'vitest'
import { camposTarea, esParaMi, nombreMiembro, responsableDe, textoResp, validarTarea, valorResp, type FormTarea, type Miembro } from '../src/domain/tareas'
import type { Tarea } from '../src/domain/types'

const equipo: Miembro[] = [{ u: 'juan', n: 'Juan', rol: 'owner' }, { u: 'pedro', n: 'Pedro', rol: 'manager' }]
const form = (x: Partial<FormTarea> = {}): FormTarea => ({ t: 'Podar el lote 2', fecha: '2026-12-10', cu: '', cuadros: [], resp: '', nota: '', ...x })

describe('tareas: responsable, lugar y foto', () => {
  it('nombre a mostrar: el cargado o el correo sin dominio', () => {
    expect(nombreMiembro(' Juan ', 'j@x.com')).toBe('Juan')
    expect(nombreMiembro(null, 'pedro.g@x.com')).toBe('pedro.g')
    expect(nombreMiembro('', null)).toBe('Sin nombre')
  })

  it('valida texto, fecha y el nombre de una persona sin la app', () => {
    expect(validarTarea(form())).toBeNull()
    expect(validarTarea(form({ t: 'ab' }))).toMatch(/al menos 3/)
    expect(validarTarea(form({ fecha: '' }))).toMatch(/fecha/)
    expect(validarTarea(form({ resp: 'otro: ' }))).toMatch(/nombre/)
  })

  it('responsable: del equipo (con id), suelto (solo nombre) o nadie, ida y vuelta', () => {
    expect(responsableDe('pedro', equipo)).toEqual({ u: 'pedro', n: 'Pedro' })
    expect(responsableDe('otro: Don Ramón ', equipo)).toEqual({ n: 'Don Ramón' })
    expect(responsableDe('', equipo)).toBeNull()
    expect(valorResp({ u: 'pedro', n: 'Pedro' })).toBe('pedro')
    expect(valorResp({ n: 'Don Ramón' })).toBe('otro:Don Ramón')
    expect(valorResp(null)).toBe('')
  })

  it('nueva: guarda todo, sin foto ni nota vacías, y quién la asignó si es para alguien del equipo', () => {
    expect(camposTarea(form({ cu: 'f1', cuadros: ['c1', 'c1', 'c2'], resp: 'pedro', foto: 'data:image/jpeg;base64,AA==' }), equipo, 'juan')).toEqual({
      t: 'Podar el lote 2', fecha: '2026-12-10', cu: 'f1', cuadros: ['c1', 'c2'], resp: { u: 'pedro', n: 'Pedro' }, foto: 'data:image/jpeg;base64,AA==', hecha: false, asig: 'juan' })
    expect(camposTarea(form({ cuadros: ['c1'] }), equipo, 'juan')).toEqual({ t: 'Podar el lote 2', fecha: '2026-12-10', cu: null, cuadros: [], resp: null, hecha: false })
  })

  it('al corregir solo viaja lo que cambió (la foto no se reenvía si no se tocó)', () => {
    const foto = 'data:image/jpeg;base64,' + 'A'.repeat(1000)
    const antes: Tarea = { t: 'Podar el lote 2', fecha: '2026-12-10', cu: 'f1', cuadros: ['c1'], hecha: false, resp: { u: 'pedro', n: 'Pedro' }, asig: 'juan', foto, nota: '' }
    const igual = form({ cu: 'f1', cuadros: ['c1'], resp: 'pedro', foto })
    expect(camposTarea(igual, equipo, 'pedro', antes)).toEqual({})
    expect(camposTarea({ ...igual, foto: undefined }, equipo, 'pedro', antes)).toEqual({ foto: null })
    expect(camposTarea({ ...igual, resp: 'juan', fecha: '2026-12-11' }, equipo, 'pedro', antes)).toEqual({ fecha: '2026-12-11', resp: { u: 'juan', n: 'Juan' }, asig: 'pedro' })
    expect(camposTarea({ ...igual, cu: 'f2', cuadros: [] }, equipo, 'pedro', antes)).toEqual({ cu: 'f2', cuadros: [] })
  })

  it('a quién se le avisa y cómo se muestra', () => {
    const t = (resp?: Tarea['resp']): Tarea => ({ t: 'x', cu: null, fecha: '2026-12-10', hecha: false, resp })
    expect(esParaMi(t(), 'juan')).toBe(true)
    expect(esParaMi(t({ n: 'Don Ramón' }), 'juan')).toBe(true)
    expect(esParaMi(t({ u: 'juan', n: 'Juan' }), 'juan')).toBe(true)
    expect(esParaMi(t({ u: 'pedro', n: 'Pedro' }), 'juan')).toBe(false)
    expect(textoResp(t({ u: 'juan', n: 'Juan' }), 'juan')).toBe('Para vos')
    expect(textoResp(t({ u: 'pedro', n: 'Pedro' }), 'juan')).toBe('Pedro')
    expect(textoResp(t(), 'juan')).toBeNull()
  })
})
