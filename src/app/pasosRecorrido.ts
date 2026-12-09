/** Pasos del recorrido de bienvenida y si ya se vio en este equipo (lógica sin React, con tests). */
export interface PasoRecorrido { page: string; icono: string; t: string; b: string; foco?: string }
export const PASOS_RECORRIDO: PasoRecorrido[] = [
  { page: 'fincas', icono: 'fincas', foco: 'form.card', t: 'Cargá tu finca',
    b: 'Ponele nombre, elegí si va a exportación o mercado interno y cuántos cuadros tiene. Después le cargás a cada cuadro su variedad, pie y año.' },
  { page: 'mapa', icono: 'mapa', foco: '.map-wrap', t: 'Dibujala en el mapa',
    b: 'Tocá tu finca y elegí “Dibujar contorno”: marcás las esquinas sobre la foto satelital (o la recorrés con el dedo) y la app calcula las hectáreas. También podés marcar la casa, el pozo o el portón.' },
  { page: 'curacion', icono: 'curacion', foco: '.page .card', t: 'Registrá tu primera cura',
    b: 'Elegí dónde aplicaste (toda la finca o algunos cuadros), qué productos y en qué dosis. Queda anotado como cuaderno de campo, listo para SENASA o GlobalG.A.P.' },
  { page: 'inicio', icono: 'inicio', foco: '.home-car', t: 'Mirá la carencia',
    b: 'En Inicio, “¿Qué se puede cosechar?” te muestra cada finca con una barra: cuántos días faltan para cosechar sin riesgo y qué cuadros ya están libres. La espera sale de la etiqueta de cada producto.' },
  { page: 'inicio', icono: 'piche', foco: '.piche-fab', t: 'Preguntale a Piche',
    b: 'Piche es tu asistente: tocá el botón verde y preguntale lo que quieras del campo, como qué aplicar para una plaga o cuándo regar. Si te molesta ahí, mantenelo apretado y movelo.' },
]

const clave = (uid: string) => `fincapp.recorrido:${uid}`
export function recorridoVisto(uid: string): boolean { try { return !!localStorage.getItem(clave(uid)) } catch { return true } }
export function marcarRecorridoVisto(uid: string) { try { localStorage.setItem(clave(uid), String(Date.now())) } catch { /* ok */ } }
