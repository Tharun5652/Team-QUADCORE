import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import { QrCodeIcon } from '@hugeicons/core-free-icons'
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useHubs, useMyLegs, useShipments } from '@/hooks/useData'
import { useLiveQuery } from '@/hooks/useRealtime'
import { api } from '@/services/api'
import { errorText, fmtDateTime } from '@/lib/format'
import { LEG_LABEL, VERIFICATION_LABEL, VERIFICATION_TONE } from '@/lib/status'
import { PHONE_RE, VEHICLES } from '@/lib/india'
import { Empty, Notice, PageHeader, Panel, Pill, SelectField, Skeleton, StatusPill, TextField } from '@/components/ui'
import { JourneyRail } from '@/components/shipments/JourneyRail'
import type { DeliveryPartner, Shipment } from '@/types/app'


function usePartner() {
  const { session } = useAuth()
  return useLiveQuery<DeliveryPartner | null>(async () => (await supabase.from('delivery_partners').select('*').eq('id', session?.user.id ?? '').maybeSingle()).data, ['delivery_partners'], [session?.user.id])
}

export function DeliveryDashboard() {
  const partner = usePartner()
  const legs = useMyLegs()
  const ships = useShipments()
  const hubs = useHubs()
  const [view, setView] = useState<'now' | 'done'>('now')
  const byId = new Map((ships.data ?? []).map((s) => [s.id, s]))
  const mine = (legs.data ?? []).filter((l) => l.status !== 'cancelled').map((l) => ({ leg: l, s: byId.get(l.shipment_id) })).filter((x): x is { leg: typeof x.leg; s: Shipment } => !!x.s)
  const now = mine.filter((x) => x.leg.status !== 'completed').sort((a, b) => a.s.expected_delivery_date.localeCompare(b.s.expected_delivery_date))
  const done = mine.filter((x) => x.leg.status === 'completed')

  if (partner.loading) return <Skeleton rows={5} />
  if (partner.data?.status !== 'approved')
    return (
      <div className="max-w-2xl">
        <PageHeader title="My assignments" />
        <Notice tone={partner.data ? VERIFICATION_TONE[partner.data.status] : 'warn'} title={partner.data ? VERIFICATION_LABEL[partner.data.status] : 'Complete your partner application'}>
          {partner.data?.status === 'rejected' ? `Reason: ${partner.data.rejection_reason}. ` : ''}
          You receive assignments once an administrator approves you. <Link className="underline" to="/delivery/profile">Open your partner profile</Link>.
        </Notice>
      </div>
    )

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="My assignments" sub={`${partner.data.vehicle_type.replace('_', ' ')} · ${partner.data.service_area}`}
        actions={<GlassButton asChild material="tinted" className="bg-midnight text-white dark:bg-cyan dark:text-midnight" icon={<HugeiconsIcon icon={QrCodeIcon} />} iconPosition="start"><Link to="/scan">Scan label</Link></GlassButton>} />
      <div className="mb-4">
        <GlassTabs aria-label="Assignments" value={view} onValueChange={setView} options={[{ value: 'now', label: `To do (${now.length})` }, { value: 'done', label: `Completed (${done.length})` }]} />
      </div>
      {legs.loading && !legs.data ? <Skeleton /> : (view === 'now' ? now : done).length === 0 ? (
        <Empty title={view === 'now' ? 'No open assignments' : 'Nothing completed yet'}>{view === 'now' ? 'New assignments from coordinators appear here with a notification.' : 'Legs you finish are listed here.'}</Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {(view === 'now' ? now : done).map(({ leg, s }) => {
            const hub = (id: string | null) => hubs.data?.find((h) => h.id === id)
            const from = leg.leg_type === 'pickup' || leg.leg_type === 'direct' ? `${s.pickup_address}, ${s.origin_city}` : `${hub(leg.from_hub_id)?.name}, ${hub(leg.from_hub_id)?.city}`
            const to = leg.leg_type === 'last_mile' || leg.leg_type === 'direct' ? `${s.delivery_address}, ${s.destination_city}` : `${hub(leg.to_hub_id)?.name}, ${hub(leg.to_hub_id)?.city}`
            return (
              <li key={leg.id}>
                <Link to={`/shipments/${s.tracking_id}`} className="block rounded-2xl border border-line bg-panel p-4 hover:border-line-strong">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="wide text-[16px] font-[750]">{s.tracking_id}</div>
                      <div className="text-[13px] text-ink-3">{LEG_LABEL[leg.leg_type]} · {leg.status === 'assigned' ? 'waiting for you to accept' : leg.status.replace('_', ' ')}</div>
                    </div>
                    <StatusPill status={s.status} delayed={s.is_delayed} />
                  </div>
                  <JourneyRail shipment={s} hubs={hubs.data ?? []} compact />
                  <dl className="mt-2 grid gap-1 text-[13.5px]">
                    <div><dt className="inline text-ink-3">Collect: </dt><dd className="inline">{from}</dd></div>
                    <div><dt className="inline text-ink-3">Deliver: </dt><dd className="inline">{to}</dd></div>
                    <div><dt className="inline text-ink-3">Load: </dt><dd className="inline">{s.package_count} packages · {s.total_weight_kg} kg{s.handling_instructions ? ` · ${s.handling_instructions}` : ''}</dd></div>
                    {s.pickup_scheduled_at && leg.leg_type !== 'linehaul' && leg.leg_type !== 'last_mile' && <div><dt className="inline text-ink-3">Pickup: </dt><dd className="inline">{fmtDateTime(s.pickup_scheduled_at)}</dd></div>}
                  </dl>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function PartnerProfile() {
  const partner = usePartner()
  const p = partner.data
  const editable = !p || p.status === 'pending' || p.status === 'rejected'
  const [f, setF] = useState({ full_name: '', phone: '', vehicle_type: '', vehicle_number: '', service_area: '' })
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (p) setF({ full_name: p.full_name, phone: p.phone, vehicle_type: p.vehicle_type, vehicle_number: p.vehicle_number ?? '', service_area: p.service_area })
  }, [p])
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  if (partner.loading) return <Skeleton />
  return (
    <div className="max-w-2xl">
      <PageHeader title="Partner profile" actions={p && <Pill tone={VERIFICATION_TONE[p.status]}>{VERIFICATION_LABEL[p.status]}</Pill>} />
      {p?.status === 'rejected' && <div className="mb-4"><Notice tone="bad" title="Application rejected">{p.rejection_reason}. Update your details and submit again.</Notice></div>}
      <Panel>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
          <TextField label="Full name" name="full_name" required disabled={!editable} value={f.full_name} onChange={set('full_name')} />
          <TextField label="Mobile" name="phone" required disabled={!editable} value={f.phone} onChange={set('phone')} />
          <SelectField label="Vehicle type" disabled={!editable} value={f.vehicle_type || null} onChange={set('vehicle_type')} options={VEHICLES} />
          <TextField label="Vehicle number" name="vehicle_number" disabled={!editable} value={f.vehicle_number} onChange={(v) => set('vehicle_number')(v.toUpperCase())} />
          <TextField label="Service area" name="service_area" required disabled={!editable} className="sm:col-span-2" value={f.service_area} onChange={set('service_area')} />
          {error && <div className="sm:col-span-2"><Notice tone="bad">{error}</Notice></div>}
          {editable ? (
            <GlassActionButton className="sm:col-span-2 justify-self-start" material="tinted" pendingLabel="Submitting" successLabel="Submitted"
              onAction={async () => {
                setError(null)
                if (!PHONE_RE.test(f.phone)) { setError('Enter a 10-digit mobile number.'); throw new Error('phone') }
                if (!f.vehicle_type || !f.service_area.trim()) { setError('Choose a vehicle and describe your service area.'); throw new Error('missing') }
                try { await api.submitPartnerApplication(f); await partner.reload() } catch (e) { setError(errorText(e)); throw e }
              }}>
              Submit for approval
            </GlassActionButton>
          ) : <p className="text-[13px] text-ink-3 sm:col-span-2">Approved details can be changed by an administrator.</p>}
        </form>
      </Panel>
    </div>
  )
}

