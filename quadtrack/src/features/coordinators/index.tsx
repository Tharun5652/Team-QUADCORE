import { useState } from 'react'
import { GlassTabs } from '@/components/liquid-glass'
import { supabase } from '@/lib/supabase'
import { useHubs, useShipments } from '@/hooks/useData'
import { useLiveQuery } from '@/hooks/useRealtime'
import { ACTIVE_STATUSES, isOverdue } from '@/lib/status'
import { Empty, Figures, PageHeader, Panel, Skeleton } from '@/components/ui'
import { ShipmentTable } from '@/components/shipments/ShipmentTable'
import type { Shipment } from '@/types/app'


export function CoordinatorDashboard() {
  const ships = useShipments()
  const hubs = useHubs()
  const all = ships.data ?? []
  const [queue, setQueue] = useState<'requests' | 'planning' | 'handover' | 'exceptions'>('requests')
  const legs = useLiveQuery(async () => (await supabase.from('shipment_route_legs').select('*')).data ?? [], ['shipment_route_legs'])
  const missingPartner = new Set((legs.data ?? []).filter((l) => !l.partner_id && l.status !== 'cancelled').map((l) => l.shipment_id))

  const lists: Record<typeof queue, Shipment[]> = {
    requests: all.filter((s) => s.status === 'pending_approval'),
    planning: all.filter((s) => s.status === 'approved' || (ACTIVE_STATUSES.includes(s.status) && missingPartner.has(s.id))),
    handover: all.filter((s) => ['pickup_scheduled', 'picked_up', 'at_origin_hub', 'dispatched', 'in_transit', 'at_destination_hub', 'out_for_delivery', 'awaiting_receipt_confirmation'].includes(s.status)),
    exceptions: all.filter((s) => s.is_delayed || s.has_open_issue || s.integrity_flag || isOverdue(s)),
  }
  return (
    <div>
      <PageHeader title="Control desk" sub="Approve requests, plan routes, assign partners and keep handovers moving." />
      <Figures loading={ships.loading && !ships.data} items={[
        { label: 'New requests', value: lists.requests.length, tone: 'warn' },
        { label: 'Need planning', value: lists.planning.length, tone: lists.planning.length ? 'warn' : undefined },
        { label: 'Moving', value: lists.handover.length, tone: 'live' },
        { label: 'Exceptions', value: lists.exceptions.length, tone: lists.exceptions.length ? 'bad' : undefined },
        { label: 'Delivered', value: all.filter((s) => s.status === 'delivered').length, tone: 'good' },
      ]} />
      <div className="mb-4 overflow-x-auto pb-1">
        <GlassTabs aria-label="Queue" value={queue} onValueChange={setQueue} options={[
          { value: 'requests', label: `Requests (${lists.requests.length})` },
          { value: 'planning', label: `Routing (${lists.planning.length})` },
          { value: 'handover', label: `In progress (${lists.handover.length})` },
          { value: 'exceptions', label: `Exceptions (${lists.exceptions.length})` },
        ]} />
      </div>
      <Panel pad={false}>
        {ships.loading && !ships.data ? <div className="p-4"><Skeleton /></div> : (
          <ShipmentTable rows={lists[queue]} hubs={hubs.data ?? []} showSeller empty={<div className="p-4"><Empty title="This queue is clear">
            {queue === 'requests' ? 'New seller requests appear here the moment they are submitted.' : queue === 'planning' ? 'Approved shipments that still need a route or a partner appear here.' : queue === 'exceptions' ? 'Delays, issues, integrity warnings and overdue shipments appear here.' : 'Shipments between pickup and receipt appear here.'}
          </Empty></div>} />
        )}
      </Panel>
    </div>
  )
}

