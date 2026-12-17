import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { AppNotification, DeliveryPartner, Hub, RouteLeg, Shipment } from '@/types/app'
import { useAuth } from './useAuth'
import { useLiveQuery } from './useRealtime'

async function q<T>(p: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  const { data, error } = await p
  if (error) throw error
  return (data ?? []) as T
}

/** Every shipment this user may see (row-level security filters by role), newest first, live. */
export function useShipments() {
  return useLiveQuery(
    () => q<Shipment[]>(supabase.from('shipments').select('*').order('created_at', { ascending: false }).limit(1000)),
    ['shipments'],
  )
}

/** Legs assigned to the signed-in delivery partner, live. */
export function useMyLegs() {
  const { session } = useAuth()
  return useLiveQuery(
    () => q<RouteLeg[]>(supabase.from('shipment_route_legs').select('*').eq('partner_id', session?.user.id ?? '')),
    ['shipment_route_legs', 'shipments'],
    [session?.user.id],
  )
}

export function useHubs() {
  return useLiveQuery(() => q<Hub[]>(supabase.from('hubs').select('*').order('state')), [])
}

export function useApprovedPartners() {
  return useLiveQuery(
    () => q<DeliveryPartner[]>(supabase.from('delivery_partners').select('*').eq('status', 'approved').order('full_name')),
    ['delivery_partners'],
  )
}

export function useNotifications() {
  const { session } = useAuth()
  return useLiveQuery(
    () =>
      q<AppNotification[]>(
        supabase.from('notifications').select('*').eq('user_id', session?.user.id ?? '').order('created_at', { ascending: false }).limit(200),
      ),
    ['notifications'],
    [session?.user.id],
  )
}

export function useSetting<T = unknown>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(fallback)
  useEffect(() => {
    supabase.from('app_settings').select('value').eq('key', key).maybeSingle().then(({ data }) => {
      if (data) setValue(data.value as T)
    })
  }, [key])
  return value
}
