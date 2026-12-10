import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Store } from '../db/store'
import { todayISO as todayISOLocal } from '../domain/dates'
import { SyncEngine, type SyncInfo } from '../sync/engine'
import { supabaseTransport } from '../sync/supabaseTransport'
import { supabase } from '../supabase/client'
import type { LocalRecord } from '../db/types'
import { useAuth } from './AuthProvider'
import { fincaDeEjemplo } from '../domain/ejemplos'
import { uuidv7 } from '../lib/ids'
import { CAMPOS_PLATA, can } from '../plans/plans'

/** `ejemplo`: se está mirando la finca de ejemplo (base aparte en este equipo, sin motor de sincronización). */
interface Ctx { store: Store; engine: SyncEngine | null; ejemplo: boolean }
interface Ejemplo { activo: boolean; ver(): void; salir(): void; borrar(): void }

/** La finca de ejemplo vive en OTRA base de IndexedDB, nunca en la de la empresa: no se sincroniza, no cuenta para el plan
 *  y borrarla es borrar esa base entera. Así es imposible que se mezcle con los datos reales. */
export const ejemploDbName = (userId: string, orgId: string) => `${Store.dbName(userId, orgId)}:ejemplo`
const claveEjemplo = (userId: string, orgId: string) => `fincapp.ejemplo:${userId}:${orgId}`
const leerFlag = (k: string) => { try { return localStorage.getItem(k) === '1' } catch { return false } }
const E = createContext<Ejemplo>({ activo: false, ver() {}, salir() {}, borrar() {} })
/** Entrar, salir o borrar la finca de ejemplo. */
export const useEjemplo = () => useContext(E)
const C = createContext<Ctx>(null as any)
const S = createContext<SyncInfo>({ status: 'idle', pending: 0, failed: 0, lastOk: null })
/** Store y motor: estables, no provocan re-render cuando cambia el estado de sincronización. */
export const useData = () => useContext(C)
/** Estado de sincronización: solo lo usan la barra superior y los avisos. */
export const useSync = () => useContext(S)

export function DataProvider({ children }: { children: ReactNode }) {
  const { user, org, mode } = useAuth()
  const [ctx, setCtx] = useState<Ctx | null>(null), [sync, setSync] = useState<SyncInfo>({ status: 'idle', pending: 0, failed: 0, lastOk: null })
  const [err, setErr] = useState<string | null>(null)
  const clave = user && org ? claveEjemplo(user.id, org.id) : ''
  const [ejemplo, setEjemplo] = useState(() => leerFlag(clave))
  useEffect(() => { setEjemplo(leerFlag(clave)) }, [clave])
  const marcar = (v: boolean) => { try { v ? localStorage.setItem(clave, '1') : localStorage.removeItem(clave) } catch { /* ok */ } setCtx(null); setEjemplo(v) }
  const ctlEjemplo: Ejemplo = {
    activo: ejemplo,
    ver: () => marcar(true),
    salir: () => marcar(false),
    // Primero se cierra la base (al salir del modo ejemplo) y recién ahí se borra; IndexedDB espera a que se cierre.
    borrar: () => { marcar(false); if (user && org) try { indexedDB.deleteDatabase(ejemploDbName(user.id, org.id)) } catch { /* ok */ } },
  }

  useEffect(() => {
    if (!user || !org) return
    let engine: SyncEngine | null = null, store: Store | null = null, off: (() => void) | undefined, dead = false
    ;(async () => {
      try {
        if (ejemplo) {
          store = await Store.open(ejemploDbName(user.id, org.id))
          if (!(await store.list('finca')).length) await store.patchMany(fincaDeEjemplo(todayISOLocal(), uuidv7))
          if (dead) { store.close(); return }
          setSync({ status: 'idle', pending: 0, failed: 0, lastOk: null }); setCtx({ store, engine: null, ejemplo: true }); return
        }
        store = await Store.open(Store.dbName(user.id, org.id))
        // El servidor ya no le manda la plata a quien no la ve; esto borra la que haya quedado de antes en este equipo.
        if (!can.verPlata(org.role)) await store.olvidarCampos(CAMPOS_PLATA)
        if (mode === 'cloud' && supabase) { engine = new SyncEngine(store, supabaseTransport(supabase), org.id) }
        if (dead) { store.close(); return }
        setCtx({ store, engine, ejemplo: false })
        if (engine) { off = engine.subscribe(setSync); engine.start(); await engine.refreshCounts() }
        if (navigator.storage?.persist) void navigator.storage.persist()   // pide al navegador que no borre los datos locales
      } catch (e: any) { setErr('No se pudo abrir el almacenamiento de este equipo. Si usás una ventana privada, abrí FincApp en una ventana normal.') }
    })()
    return () => { dead = true; off?.(); engine?.stop(); store?.close(); setCtx(null) }
  }, [user?.id, org?.id, org?.role, mode, ejemplo])

  if (err) return <div className="center"><div className="card"><h2>No se pudo abrir tus datos</h2><p>{err}</p></div></div>
  if (!ctx) return <div className="center"><p className="muted">{ejemplo ? 'Abriendo la finca de ejemplo…' : 'Abriendo tus datos…'}</p></div>
  return <E.Provider value={ctlEjemplo}><C.Provider value={ctx}><S.Provider value={sync}>{children}</S.Provider></C.Provider></E.Provider>
}

/** Lista reactiva de un tipo de registro. Se actualiza sola al guardar o al llegar cambios de la nube. */
export function useRecords(entity: string) {
  const { store } = useData()
  const [rows, setRows] = useState<LocalRecord[]>([])
  useEffect(() => {
    let alive = true; const load = () => store.list(entity).then((r) => { if (alive) setRows(r) })
    void load(); const off = store.subscribe(load, entity); return () => { alive = false; off() }
  }, [store, entity])
  return rows
}
