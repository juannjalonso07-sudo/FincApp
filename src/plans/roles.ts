/** Roles nuevos con permisos por tipo de registro. Igual que `public.rol_permisos` en la base (lo verifica tests/roles.test.ts).
 *  Dueño y Encargado no usan esta tabla: siguen con owner_only + manager_fields como antes.
 *  Un tipo que no figura para un rol: no lo ve (sync_pull no se lo manda) ni lo puede cargar. `campos` null = todos, [] = ninguno. */
export type RolNuevo = 'agronomo' | 'agrimensor'
export const ROLES_NUEVOS: readonly RolNuevo[] = ['agronomo', 'agrimensor']

export interface PermisoTipo { crea: boolean; borra: boolean; campos: string[] | null }
const lee: PermisoTipo = { crea: false, borra: false, campos: [] }
const todo: PermisoTipo = { crea: true, borra: true, campos: null }

export const PERMISOS_ROL: Readonly<Record<RolNuevo, Readonly<Record<string, PermisoTipo>>>> = {
  /** Ingeniero agrónomo: lo técnico. Firma recetas y curas; no maneja fincas, equipo ni plata. */
  agronomo: {
    finca: lee,
    cuadro: { crea: false, borra: false, campos: ['estado', 'var', 'nota', 'cond', 'pie', 'viv', 'dh', 'dp', 'dens', 'hil', 'tplan'] },
    variedad: todo, punto: lee,
    receta: todo, curacion: todo, producto: todo,
    fertilizacion: todo, fertilizante: todo,
    monitoreo: todo, trampa: todo,
    riego: todo, riegocfg: { crea: true, borra: false, campos: null }, turno: lee,
    tarea: todo,
    cosecha: lee, bin: lee, movstock: lee,
    usuario_pref: todo,
  },
  /** Agrimensor: el plano, los contornos y las superficies; certifica la medición del cuadro (`med`). */
  agrimensor: {
    finca: { crea: false, borra: false, campos: ['geo', 'ha', 'lug', 'catastro', 'rows', 'cols'] },
    cuadro: { crea: false, borra: false, campos: ['i', 'j', 'w', 'h', 'forma', 'ha', 'han', 'med'] },
    punto: todo, variedad: lee,
    usuario_pref: todo,
  },
}

export const esRolNuevo = (r: string): r is RolNuevo => (ROLES_NUEVOS as readonly string[]).includes(r)
/** Si el rol ve ese tipo de registro (Dueño y Encargado ven todos). */
export const veTipo = (r: string, tipo: string) => !esRolNuevo(r) || tipo in PERMISOS_ROL[r]
/** Si el rol puede crear registros de ese tipo. Para Dueño y Encargado decide `can` en plans.ts. */
export const creaTipo = (r: string, tipo: string) => !esRolNuevo(r) || !!PERMISOS_ROL[r][tipo]?.crea
