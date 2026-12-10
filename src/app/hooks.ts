import { useMemo } from 'react'
import { useRecords } from './DataProvider'
import { useAuth } from './AuthProvider'
import { can } from '../plans/plans'
import type { Row } from '../domain/carencia'
import type { Finca, Cuadro, Producto, Curacion, Cosecha, Riego, Tarea, Precio, Turno, Cuadrilla, Entrega, Fertilizacion, Fertilizante, Monitoreo, Trampa, MovStock, Servicio, ServicioOk } from '../domain/types'
import { calcularStock, type StockInsumo } from '../domain/stock'

export function useRows<T>(entity: string): Row<T>[] {
  const r = useRecords(entity)
  return useMemo(() => r.map((x) => ({ id: x.id, f: x.fields as unknown as T })), [r])
}
export const useFincas = () => useRows<Finca>('finca')
/** Solo cuadros de cultivo: los elementos del plano (entrada, pasillo, bomba…) quedan afuera de curas, cosechas, riego y carencia. */
export function useCuadros() { const r = useRows<Cuadro>('cuadro'); return useMemo(() => r.filter((c) => !c.f.tipo), [r]) }
/** Todo lo que se dibuja en la grilla de la finca: cuadros y elementos del plano. Solo para la pantalla Fincas. */
export const usePlano = () => useRows<Cuadro>('cuadro')
export const useCuras = () => useRows<Curacion>('curacion')
export const useCosechas = () => useRows<Cosecha>('cosecha')
export const useRiegos = () => useRows<Riego>('riego')
export const useTareas = () => useRows<Tarea>('tarea')
export const usePrecios = () => useRows<Precio>('precio')
export const useTurnos = () => useRows<Turno>('turno')
export const useCuadrillas = () => useRows<Cuadrilla>('cuadrilla')
export const useServicios = () => useRows<Servicio>('servicio')
/** Aprobaciones de labores de terceros, por id de la labor. */
export function useServiciosOk() {
  const rows = useRows<ServicioOk>('servicio_ok')
  return useMemo(() => new Map(rows.filter((r) => r.f.s).map((r) => [r.f.s, r.f])), [rows])
}
export const useEntregas = () => useRows<Entrega>('entrega')
export const useFertilizaciones = () => useRows<Fertilizacion>('fertilizacion')
export function useFertilizantes() {
  const rows = useRows<Fertilizante>('fertilizante')
  const map = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r.f])), [rows])
  return { rows, map }
}
export const useMonitoreos = () => useRows<Monitoreo>('monitoreo')
export function useTrampas() {
  const rows = useRows<Trampa>('trampa')
  const map = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r.f])), [rows])
  return { rows, map }
}
export function useProductos() {
  const rows = useRows<Producto>('producto')
  const map = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r.f])), [rows])
  return { rows, map }
}
export const useMovStock = () => useRows<MovStock>('movstock')
/** Stock del galpón: compras y ajustes menos lo aplicado en curas y fertilizaciones (ver src/domain/stock.ts). */
export function useStock(): { st: Map<string, StockInsumo>; movs: Row<MovStock>[] } {
  const movs = useMovStock(), curas = useCuras(), ferts = useFertilizaciones(), fincas = useFincas(), cuadros = useCuadros()
  const { map: productos } = useProductos(), { map: fertilizantes } = useFertilizantes()
  const st = useMemo(() => calcularStock({ movs, curas, ferts, productos, fertilizantes, fincas, cuadros }), [movs, curas, ferts, productos, fertilizantes, fincas, cuadros])
  return { st, movs }
}
/** Cultivo principal de una finca (el que más cuadros ocupa). */
export function topEsp(cuadros: Row<Cuadro>[], fincaId: string): string | null {
  const n: Record<string, number> = {}
  for (const c of cuadros) if (c.f.finca_id === fincaId && c.f.esp && c.f.estado !== 'vacio') n[c.f.esp] = (n[c.f.esp] ?? 0) + 1
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] ?? null
}
export interface Nav { go(page: string, preset?: { fincaId?: string; cuadroId?: string }): void; preset?: { fincaId?: string; cuadroId?: string } }

/** ¿El usuario puede ver montos en esta empresa? (El Encargado no: carga gastos y entregas, pero no ve la plata.) */
export function useVerPlata() { const o = useAuth().org; return !!o && can.verPlata(o.role) }
