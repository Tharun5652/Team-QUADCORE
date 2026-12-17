import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { api } from '@/services/api'
import type { AppRole, Profile } from '@/types/app'

type AuthState = {
  session: Session | null
  profile: Profile | null
  role: AppRole | null
  loading: boolean
  /** True when signed in but the account has been suspended by an administrator. */
  suspended: boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [role, setRole] = useState<AppRole | null>(null)
  const [loading, setLoading] = useState(true)

  // The role comes from the user_roles table (written only by trusted functions), never from user metadata.
  const load = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null)
      setRole(null)
      setLoading(false)
      return
    }
    const [p, r] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle(),
      supabase.from('user_roles').select('role').eq('user_id', s.user.id).maybeSingle(),
    ])
    setProfile(p.data ?? null)
    setRole((r.data?.role as AppRole) ?? null)
    setLoading(false)
    if (r.data?.role === 'customer') api.linkMyShipments().catch(() => undefined)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      load(data.session)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      // Defer the queries out of the auth callback, as Supabase recommends.
      setTimeout(() => load(s), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const value = useMemo<AuthState>(
    () => ({
      session,
      profile,
      role,
      loading,
      suspended: profile?.account_status === 'suspended',
      refresh: () => load(session),
      signOut: async () => {
        const { error } = await supabase.auth.signOut({ scope: 'local' })
        if (error) throw error
        setSession(null)
        setProfile(null)
        setRole(null)
        setLoading(false)
      },
    }),
    [session, profile, role, loading, load],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
