import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { useAuth } from './useAuth'

export type LiveTable =
  | 'shipments' | 'tracking_events' | 'custody_handovers' | 'shipment_route_legs'
  | 'notifications' | 'sellers' | 'delivery_partners'

export type LiveStatus = 'connecting' | 'live' | 'reconnecting' | 'offline' | 'error'
type Change = { table: LiveTable; eventType: string; new: Record<string, unknown>; old: Record<string, unknown> }
type Listener = (c: Change) => void

type RealtimeState = {
  status: LiveStatus
  lastEventAt: Date | null
  lastSyncAt: Date | null
  error: string | null
  subscribe: (tables: LiveTable[], fn: Listener) => () => void
  reconnect: () => void
  markSynced: () => void
}

const Ctx = createContext<RealtimeState | null>(null)
const TABLES: LiveTable[] = ['shipments', 'tracking_events', 'custody_handovers', 'shipment_route_legs', 'notifications', 'sellers', 'delivery_partners']

/**
 * One Supabase Realtime channel for the signed-in user. Row-level security decides which
 * changes reach this browser. The status shown in the top bar is the channel's real state.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const [status, setStatus] = useState<LiveStatus>('connecting')
  const [lastEventAt, setLastEventAt] = useState<Date | null>(null)
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const listeners = useRef(new Map<number, { tables: LiveTable[]; fn: Listener }>())
  const nextId = useRef(1)
  const channelRef = useRef<RealtimeChannel | null>(null)

  useEffect(() => {
    if (!session) return
    supabase.realtime.setAuth(session.access_token)
    let retry: ReturnType<typeof setTimeout> | undefined
    setStatus(attempt === 0 ? 'connecting' : 'reconnecting')

    const channel = supabase.channel(`qt-live-${session.user.id}-${attempt}`)
    for (const table of TABLES) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
        const change: Change = {
          table,
          eventType: payload.eventType,
          new: (payload.new ?? {}) as Record<string, unknown>,
          old: (payload.old ?? {}) as Record<string, unknown>,
        }
        setLastEventAt(new Date())
        for (const l of listeners.current.values()) if (l.tables.includes(table)) l.fn(change)
      })
    }
    channel.subscribe((state, err) => {
      if (state === 'SUBSCRIBED') {
        setStatus('live')
        setError(null)
        setLastSyncAt(new Date())
        // Something may have changed while we were away: let every view refetch once.
        for (const l of listeners.current.values()) for (const t of l.tables) l.fn({ table: t, eventType: 'RESYNC', new: {}, old: {} })
      } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
        setStatus('error')
        setError(err?.message ?? (state === 'TIMED_OUT' ? 'Connection timed out' : 'Realtime channel error'))
        retry = setTimeout(() => setAttempt((a) => a + 1), 4000)
      } else if (state === 'CLOSED') {
        setStatus('offline')
      }
    })
    channelRef.current = channel

    const onOffline = () => setStatus('offline')
    const onOnline = () => setAttempt((a) => a + 1)
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      clearTimeout(retry)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
      supabase.removeChannel(channel)
    }
  }, [session?.user.id, session?.access_token, attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  const value: RealtimeState = {
    status,
    lastEventAt,
    lastSyncAt,
    error,
    subscribe: (tables, fn) => {
      const id = nextId.current++
      listeners.current.set(id, { tables, fn })
      return () => listeners.current.delete(id)
    },
    reconnect: () => setAttempt((a) => a + 1),
    markSynced: () => setLastSyncAt(new Date()),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useRealtime() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useRealtime must be used inside RealtimeProvider')
  return ctx
}

/**
 * Run a query, then run it again whenever one of the given tables changes for this user.
 * Changes arriving close together are coalesced.
 */
export function useLiveQuery<T>(fetcher: () => Promise<T>, tables: LiveTable[], deps: unknown[] = []) {
  const { subscribe, markSynced } = useRealtime()
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(true)
  const fetchRef = useRef(fetcher)
  fetchRef.current = fetcher

  const run = useRef(async () => {
    try {
      const d = await fetchRef.current()
      setData(d)
      setError(null)
      markSynced()
    } catch (e) {
      setError(e)
    } finally {
      setLoading(false)
    }
  })

  useEffect(() => {
    setLoading(true)
    run.current()
    let timer: ReturnType<typeof setTimeout> | undefined
    const off = subscribe(tables, () => {
      clearTimeout(timer)
      timer = setTimeout(() => run.current(), 250)
    })
    return () => {
      clearTimeout(timer)
      off()
    }
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps

  return { data, error, loading, reload: () => run.current() }
}
