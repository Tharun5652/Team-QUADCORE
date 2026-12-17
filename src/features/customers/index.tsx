import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { GlassTabs } from '@/components/liquid-glass'
import { supabase } from '@/lib/supabase'
import { useHubs, useShipments } from '@/hooks/useData'
import { useLiveQuery } from '@/hooks/useRealtime'
import { fmtAgo, fmtDate } from '@/lib/format'
import { STATUS_LABEL } from '@/lib/status'
import { Empty, Notice, PageHeader, Panel, Skeleton, StatusPill } from '@/components/ui'
import { JourneyRail } from '@/components/shipments/JourneyRail'
import type { TrackingEvent } from '@/types/app'


export function CustomerDashboard() {
  const ships = useShipments()
  const hubs = useHubs()
  const all = ships.data ?? []
  const [view, setView] = useState<'active' | 'delivered'>('active')
  const active = all.filter((s) => !['delivered', 'cancelled', 'rejected'].includes(s.status))
  const delivered = all.filter((s) => s.status === 'delivered')
  const ids = useMemo(() => all.map((s) => s.id), [all])
  const events = useLiveQuery<TrackingEvent[]>(async () => {
    if (!ids.length) return []
    return (await supabase.from('tracking_events').select('*').in('shipment_id', ids).order('created_at', { ascending: false }).limit(8)).data ?? []
  }, ['tracking_events'], [ids.join()])
  const tracking = (id: string) => all.find((s) => s.id === id)?.tracking_id

  return (
    <div>
      <PageHeader title="My shipments" sub="Paper shipments addressed to your verified email, updated as they move." />
      {all.some((s) => s.status === 'awaiting_receipt_confirmation') && (
        <div className="mb-5"><Notice tone="live" title="Waiting for your confirmation">
          {all.filter((s) => s.status === 'awaiting_receipt_confirmation').map((s) => <Link key={s.id} className="wide mr-3 font-[700] underline" to={`/shipments/${s.tracking_id}`}>{s.tracking_id}</Link>)}
          was handed over. Check the packages and confirm receipt.
        </Notice></div>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <div className="mb-4"><GlassTabs aria-label="Shipments" value={view} onValueChange={setView} options={[{ value: 'active', label: `On the way (${active.length})` }, { value: 'delivered', label: `Delivered (${delivered.length})` }]} /></div>
          {ships.loading && !ships.data ? <Skeleton /> : (view === 'active' ? active : delivered).length === 0 ? (
            <Empty title={view === 'active' ? 'Nothing on the way' : 'No deliveries yet'} action={<Link className="underline" to="/scan">Track by tracking ID</Link>}>
              Shipments appear here when a seller sends paper to the email on your account.
            </Empty>
          ) : (
            <ul className="flex flex-col gap-3">
              {(view === 'active' ? active : delivered).map((s) => (
                <li key={s.id}>
                  <Link to={`/shipments/${s.tracking_id}`} className="block rounded-2xl border border-line bg-panel p-4 hover:border-line-strong">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="wide text-[17px] font-[750]">{s.tracking_id}</div>
                        <div className="text-[13px] text-ink-3">{s.paper_type}, {s.quantity} {s.quantity_unit} · from {s.origin_city}</div>
                      </div>
                      <StatusPill status={s.status} delayed={s.is_delayed} />
                    </div>
                    <div className="mt-3"><JourneyRail shipment={s} hubs={hubs.data ?? []} /></div>
                    <div className="mt-1 flex flex-wrap gap-x-5 text-[13px] text-ink-2">
                      <span>Expected {fmtDate(s.expected_delivery_date)}</span>
                      {s.last_location_label && <span>Last seen: {s.last_location_label} ({fmtAgo(s.last_location_at)})</span>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Panel title="Latest updates">
          {(events.data ?? []).length === 0 ? <p className="text-[14px] text-ink-3">Updates appear here as your shipments move.</p> : (
            <ol className="space-y-3">
              {(events.data ?? []).map((e) => (
                <li key={e.id} className="text-[13.5px]">
                  <Link className="wide text-[12px] font-[700] underline" to={`/shipments/${tracking(e.shipment_id)}`}>{tracking(e.shipment_id)}</Link>
                  <div>{e.message}</div>
                  <div className="text-[12px] text-ink-3">{fmtAgo(e.created_at)}{e.status_to ? ` · ${STATUS_LABEL[e.status_to]}` : ''}</div>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  )
}
