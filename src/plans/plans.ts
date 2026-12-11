export type Plan = 'free' | 'pro'
export type Role = 'owner' | 'manager'

export const PLAN_INFO = {
  free: { name: 'Gratis', maxFincas: 1, regionalPrices: false, exportReports: false, pichePorMes: 5 },
  pro: { name: 'Pro', maxFincas: Infinity, regionalPrices: true, exportReports: true, pichePorMes: 300 },   // mismo tope que public.piche_limite
} as const

/** Planes abiertos por ahora (11/12/2026, pedido de Juan): mientras la gente prueba la app, todos tienen lo del Pro
 *  (fincas y empresas sin límite, pizarra de precios, reportes en PDF y Excel) y la pantalla Plan dice "Próximamente".
 *  Piche NO: sigue con el tope de su plan pagado (`org.plan`). Igual que `private.ajustes.planes_abiertos` en la base:
 *  para volver a cobrar, poner las dos en false. */
export const PLANES_ABIERTOS = true

export type Feature = 'regionalPrices' | 'exportReports'
export const canUse = (plan: Plan, f: Feature) => PLANES_ABIERTOS || PLAN_INFO[plan][f]
export const fincasLeft = (plan: Plan, current: number) => PLANES_ABIERTOS ? Infinity : Math.max(0, PLAN_INFO[plan].maxFincas - current)

export const ROLE_NAME: Record<Role, string> = { owner: 'Dueño', manager: 'Encargado' }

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
  loadOperations: (_r: Role) => true,
  /** "Cómo está plantado" el cuadro: conducción, pie, vivero, marco, plantas/ha, hileras y tipo de plantación (manager_fields en entity_types). Cultivo, año, superficie, nombre y plano siguen siendo del Dueño. */
  editCuadroDatos: (_r: Role) => true,
  /** Ver montos: totales de Costos, lo que se cobra de las entregas, precios y tarifas. El Encargado carga gastos y entregas
   *  pero no ve la plata; el servidor tampoco se la manda (private.ve_plata en la base). Un rol nuevo (p. ej. Contratista)
   *  entra acá y en private.ve_plata, nada más. */
  verPlata: (r: Role) => r === 'owner',
  /** Aprobar o rechazar labores de terceros y marcarlas pagadas (servicio_ok es owner_only en el servidor). */
  aprobarServicios: (r: Role) => r === 'owner',
}
