import { Link } from 'react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import { QrCodeIcon } from '@hugeicons/core-free-icons'
import { GlassButton } from '@/components/liquid-glass'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useHubs, useShipments } from '@/hooks/useData'
import { useLiveQuery } from '@/hooks/useRealtime'
import { fmtDateTime } from '@/lib/format'
import { Empty, Figures, Notice, PageHeader, Panel, Pill, Skeleton } from '@/components/ui'
import { ShipmentTable } from '@/components/shipments/ShipmentTable'


export function HubDashboard() {
  const { session } = useAuth()
  const hubs = useHubs()
  const ships = useShipments()
  const mine = (hubs.data ?? []).filter((h) => h.operator_id === session?.user.id)
  const ids = mine.map((h) => h.id)
  const all = ships.data ?? []
  const incoming = all.filter((s) => (ids.includes(s.origin_hub_id ?? '') && ['pickup_scheduled', 'picked_up'].includes(s.status)) || (ids.includes(s.destination_hub_id ?? '') && ['dispatched', 'in_transit'].includes(s.status)))
  const onFloor = all.filter((s) => ids.includes(s.current_hub_id ?? ''))
  const outgoing = all.filter((s) => ids.includes(s.origin_hub_id ?? '') && ['dispatched', 'in_transit'].includes(s.status) || (ids.includes(s.destination_hub_id ?? '') && s.status === 'out_for_delivery'))
  const custody = useLiveQuery(async () => {
    if (!ids.length) return []
    return (await supabase.from('custody_handovers').select('*').in('hub_id', ids).order('created_at', { ascending: false }).limit(12)).data ?? []
  }, ['custody_handovers'], [ids.join()])

  if (hubs.loading && !hubs.data) return <Skeleton rows={5} />
  if (!mine.length)
    return (
      <div className="max-w-2xl">
        <PageHeader title="Hub floor" />
        <Notice tone="warn" title="No hub assigned to you yet">An administrator assigns hub operators to hubs. You will see incoming and outgoing shipments here once that is done.</Notice>
      </div>
    )
  return (
    <div>
      <PageHeader title={mine.map((h) => h.name).join(' & ')} sub={`${mine[0].address}, ${mine[0].city}, ${mine[0].state} ${mine[0].pin_code}${mine[0].is_demo ? ' · demonstration hub' : ''}`}
        actions={<GlassButton asChild material="tinted" className="bg-midnight text-white dark:bg-cyan dark:text-midnight" icon={<HugeiconsIcon icon={QrCodeIcon} />} iconPosition="start"><Link to="/scan">Scan arrival</Link></GlassButton>} />
      <Figures items={[
        { label: 'Expected', value: incoming.length, tone: 'warn' },
        { label: 'On the floor', value: onFloor.length, tone: 'live' },
        { label: 'Left today', value: outgoing.filter((s) => new Date(s.updated_at).toDateString() === new Date().toDateString()).length },
        { label: 'Integrity flags', value: onFloor.filter((s) => s.integrity_flag).length, tone: 'bad' },
      ]} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel pad={false} title="Incoming">
          <ShipmentTable rows={incoming} hubs={hubs.data ?? []} showCustomer={false} empty={<div className="p-4"><Empty title="Nothing on the way">Shipments routed to your hub appear here when they are picked up or dispatched.</Empty></div>} />
        </Panel>
        <Panel pad={false} title="On the floor, waiting to leave">
          <ShipmentTable rows={onFloor} hubs={hubs.data ?? []} showCustomer={false} empty={<div className="p-4"><Empty title="The floor is clear" /></div>} />
        </Panel>
      </div>
      <Panel className="mt-5" title="Recent custody transfers at your hub">
        {(custody.data ?? []).length === 0 ? <p className="text-[14px] text-ink-3">None yet.</p> : (
          <ul className="divide-y divide-line text-[13.5px]">
            {(custody.data ?? []).map((c) => (
              <li key={c.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span><Link className="wide font-[700] underline" to={`/shipments/${c.tracking_id}`}>{c.tracking_id}</Link> · {c.from_label} to {c.to_label} · {c.package_count}/{c.expected_package_count}</span>
                <span className="text-ink-3">{fmtDateTime(c.created_at)} {!c.integrity_ok && <Pill tone="bad">Check failed</Pill>}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}

