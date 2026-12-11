export type Plan = 'free' | 'pro'
export type Role = 'owner' | 'manager' | 'agronomo' | 'agrimensor'

export const PLAN_INFO = {
  free: { name: 'Gratis', maxFincas: 1, regionalPrices: false, exportReports: false, pichePorMes: 5 },
  pro: { name: 'Pro', maxFincas: Infinity, regionalPrices: true, exportReports: true, pichePorMes: 300 },   // mismo tope que public.piche_limite
} as const

export type Feature = 'regionalPrices' | 'exportReports'
export const canUse = (plan: Plan, f: Feature) => PLAN_INFO[plan][f]
export const fincasLeft = (plan: Plan, current: number) => Math.max(0, PLAN_INFO[plan].maxFincas - current)

export const ROLE_NAME: Record<Role, string> = { owner: 'Dueño', manager: 'Encargado', agronomo: 'Ingeniero agrónomo', agrimensor: 'Agrimensor' }
/** Qué hace cada rol, en una línea (se muestra al invitar). */
export const ROLE_DESC: Record<Role, string> = {
  owner: 'Puede todo: fincas, equipo, plata y plan.',
  manager: 'Carga el trabajo de todos los días. No ve la plata.',
  agronomo: 'Firma recetas y curas, carga monitoreo, fertilización y riego. No ve la plata.',
  agrimensor: 'Dibuja el plano, corrige superficies y certifica la medición de cada cuadro. Solo ve fincas y cuadros.',
}
/** Orden en que se ofrecen al invitar. */
export const ROLES_INVITAR: readonly Role[] = ['manager', 'agronomo', 'agrimensor', 'owner']

/** Campos con plata de cada tipo de registro. Igual que `entity_types.campos_plata` en la base (lo verifica tests/plata.test.ts):
 *  sync_pull no se los manda a quien no puede ver plata, aunque los haya cargado él. Moneda y estado no son plata. */
export const CAMPOS_PLATA: Readonly<Record<string, readonly string[]>> = {
  gasto: ['monto'],          // lo que se pagó
  entrega: ['precio'],       // lo que paga el empaque o comprador por kg
  precio: ['p'],             // precios que te pagan (Mercado → Tus precios)
  producto: ['pr'],          // precio del agroquímico
  fertilizante: ['pr'],      // precio del fertilizante
  cuadrilla: ['tarifa'],     // pago por bin
  riegocfg: ['costoM3'],     // costo del agua por m³
  servicio: ['tarifa'],      // labor de terceros: tarifa por unidad
  servicio_ok: ['tarifa', 'monto'],   // lo aprobado y pagado
}
/** Lo que cada rol puede hacer en la interfaz. El servidor lo vuelve a verificar (RLS + sync_push). */
export const can = {
  manageFincas: (r: Role) => r === 'owner',
  manageMembers: (r: Role) => r === 'owner',
  manageBilling: (r: Role) => r === 'owner',
  loadOperations: (r: Role) => r === 'owner' || r === 'manager' || r === 'agronomo',
  /** "Cómo está plantado" el cuadro: conducción, pie, vivero, marco, plantas/ha, hileras y tipo de plantación (manager_fields en entity_types). Cultivo, año, superficie, nombre y plano siguen siendo del Dueño. */
  editCuadroDatos: (r: Role) => r === 'owner' || r === 'manager' || r === 'agronomo',
  /** Ver montos: totales de Costos, lo que se cobra de las entregas, precios y tarifas. El Encargado carga gastos y entregas
   *  pero no ve la plata; el servidor tampoco se la manda (private.ve_plata en la base). Un rol nuevo (p. ej. Contratista)
   *  entra acá y en private.ve_plata, nada más. */
  verPlata: (r: Role) => r === 'owner',
  /** Aprobar o rechazar labores de terceros y marcarlas pagadas (servicio_ok es owner_only en el servidor). */
  aprobarServicios: (r: Role) => r === 'owner',
  /** Plano y superficies: mover y redimensionar cuadros, superficie bruta y neta, contorno y hectáreas de la finca, catastro. */
  editarPlano: (r: Role) => r === 'owner' || r === 'agrimensor',
  /** Certificar la medición de un cuadro (queda quién midió y cuándo). */
  certificarMedicion: (r: Role) => r === 'agrimensor',
  /** Firmar recetas (orden de cura) como responsable técnico. */
  firmarRecetas: (r: Role) => r === 'owner' || r === 'agronomo',
}
