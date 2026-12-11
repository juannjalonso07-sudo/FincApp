import type { Role } from '../plans/plans'
import { useEffect, useState } from 'react'
import { supabase } from '../supabase/client'
import { useAuth } from './AuthProvider'
import { nombreMiembro, type Miembro } from '../domain/tareas'

const clave = (org: string) => `fincapp.equipo:${org}`
function guardado(org: string): Miembro[] { try { const x = JSON.parse(localStorage.getItem(clave(org)) || '[]'); return Array.isArray(x) ? x : [] } catch { return [] } }

/**
 * Las personas del equipo de la empresa abierta, para asignarles tareas.
 * Se piden al servidor (`org_miembros`) y se guardan en el equipo, así se puede asignar sin señal.
 * Sin nube o si todavía no se pudo pedir, al menos aparece la persona que está usando la app.
 */
export function useEquipo(): Miembro[] {
  const { user, org, mode } = useAuth(), orgId = org?.id ?? ''
  const [lista, setLista] = useState<Miembro[]>(() => guardado(orgId))
  useEffect(() => {
    setLista(guardado(orgId))
    if (mode !== 'cloud' || !supabase || !orgId || orgId === 'local') return
    let vivo = true
    void supabase.rpc('org_miembros', { p_org: orgId }).then(({ data, error }) => {
      if (error || !Array.isArray(data) || !vivo) return
      const l: Miembro[] = data.map((m: { user_id: string; role: Role; nombre: string | null; email: string | null }) => ({ u: m.user_id, rol: m.role, n: nombreMiembro(m.nombre, m.email) }))
      setLista(l); try { localStorage.setItem(clave(orgId), JSON.stringify(l)) } catch { /* ok */ }
    })
    return () => { vivo = false }
  }, [orgId, mode])
  if (!user || user.id === 'local') return lista
  if (lista.some((m) => m.u === user.id)) return lista
  return [{ u: user.id, n: nombreMiembro(user.name, user.email), rol: org?.role ?? 'owner' }, ...lista]
}
