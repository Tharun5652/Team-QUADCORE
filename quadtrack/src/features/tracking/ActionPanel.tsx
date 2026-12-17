import { useState, type ReactNode } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Location01Icon } from '@hugeicons/core-free-icons'
import { GlassActionButton, GlassButton, GlassSlideToConfirm } from '@/components/liquid-glass'
import { GlassDateReel } from '@/components/liquid-glass/glass-date-reel'
import { ActionDialog } from '@/components/ActionDialog'
import { Notice, SelectField, TextArea, TextField } from '@/components/ui'
import { api } from '@/services/api'
import { errorText } from '@/lib/format'
import { LEG_LABEL, ROUTE_LABEL, STATUS_LABEL } from '@/lib/status'
import { useAuth } from '@/hooks/useAuth'
import { useApprovedPartners, useHubs } from '@/hooks/useData'
import type { Hub, LegType, Participants, PackageCondition, RouteLeg, RouteType, Shipment, ShipmentAction } from '@/types/app'

const CONDITIONS = [
  { value: 'good', label: 'Good, sealed' },
  { value: 'damaged', label: 'Damaged' },
  { value: 'missing_items', label: 'Missing items' },
]

/**
 * The handover check: count the packages, note their condition, then slide to confirm.
 * A scan only identified the shipment; this slide is the deliberate act that records custody.
 */
function Handover({ shipment, label, slideLabel, onConfirm, extra }: {
  shipment: Shipment
  label: string
  slideLabel: string
  onConfirm: (p: { package_count: number; condition: PackageCondition; notes: string }) => Promise<unknown>
  extra?: ReactNode
}) {
  const [count, setCount] = useState(String(shipment.package_count))
  const [condition, setCondition] = useState<PackageCondition>('good')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const n = Number(count)
  const mismatch = Number.isInteger(n) && n !== shipment.package_count
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-panel-2 p-4">
      <div>
        <h3 className="text-[15px] font-[650]">{label}</h3>
        <p className="text-[13px] text-ink-3">Expected {shipment.package_count} packages. Count what you are handed.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Packages counted" name="package_count" inputMode="numeric" required value={count} onChange={(v) => setCount(v.replace(/\D/g, ''))} />
        <SelectField label="Condition" value={condition} onChange={(v) => setCondition(v as PackageCondition)} options={CONDITIONS} />
      </div>
      {extra}
      <TextArea label="Notes (optional)" value={notes} onChange={setNotes} rows={2} />
      {(mismatch || condition !== 'good') && (
        <Notice tone="warn" title="This will be recorded as an integrity warning">
          {mismatch && `${n} of ${shipment.package_count} packages counted. `}
          {condition !== 'good' && 'Condition is not good. '}The coordinator is alerted and the passport marks this handover.
        </Notice>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      <GlassSlideToConfirm size="md" pendingLabel="Recording" successLabel="Recorded" errorLabel="Not recorded, slide again"
        fillClassName="bg-cyan text-midnight"
        onConfirm={async () => {
          setError(null)
          if (!Number.isInteger(n) || n < 0) {
            setError('Enter the number of packages counted.')
            throw new Error('count')
          }
          try {
            await onConfirm({ package_count: n, condition, notes })
          } catch (e) {
            setError(errorText(e))
            throw e
          }
        }}>
        {slideLabel}
      </GlassSlideToConfirm>
    </div>
  )
}

function LocationReport({ shipment }: { shipment: Shipment }) {
  const [label, setLabel] = useState('')
  const [coords, setCoords] = useState<{ lat: number; lng: number; acc: number } | null>(null)
  const [geoMsg, setGeoMsg] = useState<string | null>(null)
  return (
    <ActionDialog
      trigger="Report location"
      triggerProps={{ icon: <HugeiconsIcon icon={Location01Icon} />, iconPosition: 'start' }}
      title="Report current location"
      description="Describe where the shipment is. Sharing your device location is optional and happens only when you press the button."
      confirmLabel="Report location"
      onOpen={() => { setCoords(null); setGeoMsg(null) }}
      onConfirm={() =>
        api.action(shipment.id, 'report_location', coords
          ? { label, lat: coords.lat, lng: coords.lng, source: 'browser_geolocation' }
          : { label, source: 'manual' })
      }
    >
      <TextField label="Where are you?" name="label" required placeholder="e.g. Toll plaza near Kurnool, NH44" value={label} onChange={setLabel} />
      <div className="flex flex-col items-start gap-2">
        <GlassButton size="sm" type="button" onClick={() => {
          if (!navigator.geolocation) return setGeoMsg('This browser cannot share location. The description alone will be recorded.')
          setGeoMsg('Waiting for your permission…')
          navigator.geolocation.getCurrentPosition(
            (p) => { setCoords({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }); setGeoMsg(null) },
            (e) => setGeoMsg(e.code === 1 ? 'Location permission was refused. The description alone will be recorded.' : 'Location is unavailable right now. The description alone will be recorded.'),
            { enableHighAccuracy: true, timeout: 12000 },
          )
        }}>
          Attach my device location
        </GlassButton>
        {coords && <p className="text-[13px] text-ink-2">Attached: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)} (accurate to about {Math.round(coords.acc)} m). It is labelled as shared from your device.</p>}
        {geoMsg && <p className="text-[13px] text-ink-3">{geoMsg}</p>}
      </div>
    </ActionDialog>
  )
}

function DelayControls({ shipment }: { shipment: Shipment }) {
  const [reason, setReason] = useState('')
  if (shipment.is_delayed) {
    return (
      <GlassActionButton size="md" pendingLabel="Clearing" successLabel="Back on schedule" onAction={() => api.action(shipment.id, 'clear_delay', {})}>
        Mark back on schedule
      </GlassActionButton>
    )
  }
  return (
    <ActionDialog trigger="Report delay" title="Report a delay" description="The seller, customer and coordinators are notified." confirmLabel="Report Delay"
      onOpen={() => setReason('')} onConfirm={() => api.action(shipment.id, 'report_delay', { reason })}>
      <TextArea label="What is causing the delay?" required value={reason} onChange={setReason} placeholder="e.g. Heavy rain on NH44, expect 6 hours" />
    </ActionDialog>
  )
}

function IssueReport({ shipment }: { shipment: Shipment }) {
  const [type, setType] = useState('damaged')
  const [desc, setDesc] = useState('')
  return (
    <ActionDialog trigger="Report an issue" title="Report a problem with this shipment" confirmLabel="Send Report"
      description="Coordinators and administrators are alerted straight away."
      onOpen={() => setDesc('')} onConfirm={() => api.action(shipment.id, 'report_issue', { issue_type: type, description: desc })}>
      <SelectField label="What is wrong?" value={type} onChange={setType} options={[
        { value: 'damaged', label: 'Damaged packages' }, { value: 'missing', label: 'Missing packages' },
        { value: 'incorrect', label: 'Wrong paper or quantity' }, { value: 'other', label: 'Something else' },
      ]} />
      <TextArea label="Describe it" required value={desc} onChange={setDesc} />
    </ActionDialog>
  )
}

function NoteDialog({ shipment, action, title, trigger }: { shipment: Shipment; action: ShipmentAction; title: string; trigger: string }) {
  const [text, setText] = useState('')
  const key = action === 'transit_update' ? 'message' : action === 'resolve_issue' ? 'resolution' : 'note'
  return (
    <ActionDialog trigger={trigger} title={title} confirmLabel={trigger} onOpen={() => setText('')}
      onConfirm={() => api.action(shipment.id, action, { [key]: text })}>
      <TextArea label={action === 'correction' ? 'What should the record say? The original event stays as it is.' : 'Text'} required value={text} onChange={setText} />
    </ActionDialog>
  )
}

function PlanRoute({ shipment, hubs }: { shipment: Shipment; hubs: Hub[] }) {
  const partners = useApprovedPartners()
  const interstate = shipment.origin_state !== shipment.destination_state
  const [rt, setRt] = useState<RouteType>(shipment.route_type ?? (interstate ? 'multi_hub' : 'single_hub'))
  const [oh, setOh] = useState(shipment.origin_hub_id ?? hubs.find((h) => h.is_active && h.state === shipment.origin_state)?.id ?? '')
  const [dh, setDh] = useState(shipment.destination_hub_id ?? hubs.find((h) => h.is_active && h.state === shipment.destination_state)?.id ?? '')
  const [pp, setPp] = useState('')
  const [lp, setLp] = useState('')
  const [mp, setMp] = useState('')
  const [when, setWhen] = useState<string | null>(null)
  const hubOpts = hubs.filter((h) => h.is_active).map((h) => ({ value: h.id, label: `${h.name} (${h.state})` }))
  const partnerOpts = (partners.data ?? []).map((p) => ({ value: p.id, label: `${p.full_name} · ${p.vehicle_type.replace('_', ' ')} · ${p.service_area}` }))
  return (
    <ActionDialog wide trigger={shipment.route_type ? 'Re-plan route' : 'Plan route & assign'} triggerProps={{ material: 'tinted', className: 'bg-midnight text-white dark:bg-cyan dark:text-midnight' }}
      title="Plan Route" description={`${shipment.origin_city}, ${shipment.origin_state} to ${shipment.destination_city}, ${shipment.destination_state}. ${interstate ? 'Interstate: two hubs suggested.' : 'Same state: a direct or one-hub route is enough.'}`}
      confirmLabel="Save Route"
      onConfirm={() => api.action(shipment.id, 'plan_route', {
        route_type: rt, origin_hub_id: oh, destination_hub_id: dh, pickup_partner_id: pp, linehaul_partner_id: lp, last_mile_partner_id: mp,
        pickup_scheduled_at: when ? new Date(when).toISOString() : '',
      })}>
      <SelectField label="Route" value={rt} onChange={(v) => setRt(v as RouteType)} options={(Object.keys(ROUTE_LABEL) as RouteType[]).map((k) => ({ value: k, label: ROUTE_LABEL[k] }))} />
      {rt !== 'direct' && <SelectField label={rt === 'single_hub' ? 'Hub' : 'Origin hub'} value={oh || null} onChange={setOh} options={hubOpts} />}
      {rt === 'multi_hub' && <SelectField label="Destination hub" value={dh || null} onChange={setDh} options={hubOpts} />}
      <SelectField label={rt === 'direct' ? 'Delivery partner (pickup to customer)' : 'Pickup partner (seller to hub)'} value={pp || null} onChange={setPp} options={partnerOpts} placeholder={partners.loading ? 'Loading partners' : partnerOpts.length ? 'Choose a partner' : 'No approved partners yet'} />
      {rt === 'multi_hub' && <SelectField label="Interstate partner (can be assigned later)" value={lp || null} onChange={setLp} options={partnerOpts} />}
      {rt !== 'direct' && <SelectField label="Last-mile partner (can be assigned later)" value={mp || null} onChange={setMp} options={partnerOpts} />}
      <div className="flex flex-col gap-2">
        <span className="px-1 text-[13px] font-[600] text-ink-2">Pickup time</span>
        <GlassDateReel aria-label="Pickup time" mode="datetime" minuteStep={15} onValueChange={(v) => setWhen(v)} />
        <p className="px-1 text-[12px] text-ink-3">{when ? `Pickup at ${new Date(when).toLocaleString('en-IN')}` : 'Spin the reels to schedule the pickup, or leave it unscheduled.'}</p>
      </div>
    </ActionDialog>
  )
}

function AssignLeg({ shipment, leg }: { shipment: Shipment; leg: RouteLeg }) {
  const partners = useApprovedPartners()
  const [pid, setPid] = useState(leg.partner_id ?? '')
  return (
    <ActionDialog trigger={`${leg.partner_id ? 'Change' : 'Assign'} ${LEG_LABEL[leg.leg_type].toLowerCase()} partner`} title={`Assign ${LEG_LABEL[leg.leg_type]} Partner`}
      confirmLabel="Assign Partner" onConfirm={() => api.action(shipment.id, 'assign_leg', { leg_type: leg.leg_type, partner_id: pid })}>
      <SelectField label="Delivery partner" value={pid || null} onChange={setPid} options={(partners.data ?? []).map((p) => ({ value: p.id, label: `${p.full_name} · ${p.service_area}` }))} />
    </ActionDialog>
  )
}

function Deliver({ shipment }: { shipment: Shipment }) {
  const [receiver, setReceiver] = useState(shipment.customer_name)
  const [file, setFile] = useState<File | null>(null)
  return (
    <Handover shipment={shipment} label="Hand over to the customer" slideLabel="Slide to confirm delivery"
      extra={
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Received by" name="receiver" required value={receiver} onChange={setReceiver} />
          <label className="flex flex-col gap-1.5">
            <span className="px-1 text-[13px] font-[600] text-ink-2">Proof of delivery photo (optional)</span>
            <input type="file" accept="image/*,application/pdf" capture="environment" className="qt-field" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
        </div>
      }
      onConfirm={async (p) => {
        let proof_path = ''
        if (file) {
          if (file.size > 5 * 1024 * 1024) throw new Error('The proof file is larger than 5 MB.')
          proof_path = await api.upload('delivery-proofs', `${shipment.id}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`, file)
        }
        return api.action(shipment.id, 'deliver', { ...p, receiver_name: receiver, proof_path }, 'out_for_delivery')
      }}
    />
  )
}

/** What the signed-in person can do with this shipment right now. The database re-checks every action. */
export function ActionPanel({ shipment: s, legs, participants }: { shipment: Shipment; legs: RouteLeg[]; participants: Participants | null }) {
  const { role, session } = useAuth()
  const uid = session?.user.id
  const hubs = useHubs()
  const myHubs = (hubs.data ?? []).filter((h) => h.operator_id === uid).map((h) => h.id)
  const staff = role === 'coordinator' || role === 'admin' || role === 'super_admin'
  const myLegs = legs.filter((l) => l.partner_id === uid && l.status !== 'cancelled')
  const leg = (t: LegType) => legs.find((l) => l.leg_type === t)
  const mine = (t: LegType) => myLegs.find((l) => l.leg_type === t)
  const [reject, setReject] = useState('')
  const [cancelReason, setCancelReason] = useState('')
  const [confirmReason, setConfirmReason] = useState('')
  const parts: ReactNode[] = []
  const tools: ReactNode[] = []
  const active = !['delivered', 'cancelled', 'rejected', 'pending_approval'].includes(s.status)

  // ---------------------------------------------------------------- coordinator / admin
  if (staff) {
    if (s.status === 'pending_approval') {
      parts.push(
        <div key="review" className="flex flex-wrap items-center gap-2">
          <GlassActionButton material="tinted" className="bg-emerald text-white" pendingLabel="Approving" successLabel="Approved" onAction={() => api.action(s.id, 'approve', {}, 'pending_approval')}>
            Approve request
          </GlassActionButton>
          <ActionDialog trigger="Reject" title="Reject This Request?" description="The seller sees your reason." confirmLabel="Reject Request"
            onOpen={() => setReject('')} onConfirm={() => api.action(s.id, 'reject', { reason: reject }, 'pending_approval')}>
            <TextArea label="Reason" required value={reject} onChange={setReject} placeholder="e.g. GSM 30 is below our handling minimum for this route" />
          </ActionDialog>
        </div>,
      )
    }
    if (s.status === 'approved' || s.status === 'pickup_scheduled') parts.push(<PlanRoute key="plan" shipment={s} hubs={hubs.data ?? []} />)
    for (const l of legs) {
      if ((l.leg_type === 'linehaul' || l.leg_type === 'last_mile') && ['assigned', 'accepted'].includes(l.status) && s.route_type && !['delivered', 'cancelled'].includes(s.status))
        parts.push(<AssignLeg key={l.id} shipment={s} leg={l} />)
    }
    if (['pending_approval', 'approved', 'pickup_scheduled'].includes(s.status))
      tools.push(
        <ActionDialog key="cancel" trigger="Cancel shipment" title="Cancel This Shipment?" description="Assigned partners are released. This cannot be undone." confirmLabel="Cancel Shipment"
          onOpen={() => setCancelReason('')} onConfirm={() => api.action(s.id, 'cancel', { reason: cancelReason })}>
          <TextArea label="Reason" value={cancelReason} onChange={setCancelReason} />
        </ActionDialog>,
      )
    if (s.status === 'awaiting_receipt_confirmation')
      tools.push(
        <ActionDialog key="confirm" trigger="Confirm on customer's behalf" title="Confirm Receipt for the Customer?" description="Use this only when the customer cannot confirm themselves. Your reason is recorded." confirmLabel="Confirm Receipt"
          onOpen={() => setConfirmReason('')} onConfirm={() => api.action(s.id, 'confirm_receipt', { reason: confirmReason }, 'awaiting_receipt_confirmation')}>
          <TextArea label="Reason" required value={confirmReason} onChange={setConfirmReason} placeholder="e.g. Customer confirmed by phone at 14:10" />
        </ActionDialog>,
      )
    if (s.has_open_issue || s.integrity_flag) tools.push(<NoteDialog key="resolve" shipment={s} action="resolve_issue" title="Resolve the issue" trigger="Resolve issue" />)
    if (active) tools.push(<DelayControls key="delay" shipment={s} />)
    tools.push(<NoteDialog key="note" shipment={s} action="add_note" title="Add a note to the journey" trigger="Add note" />)
    tools.push(<NoteDialog key="corr" shipment={s} action="correction" title="Add a correction" trigger="Add correction" />)
  }

  // ---------------------------------------------------------------- delivery partner
  if (role === 'delivery_partner' && myLegs.length) {
    const waiting = myLegs.find((l) => l.status === 'assigned')
    if (waiting)
      parts.push(
        <div key="accept" className="flex flex-col gap-2 rounded-2xl border border-line bg-panel-2 p-4">
          <h3 className="text-[15px] font-[650]">New assignment: {LEG_LABEL[waiting.leg_type]}</h3>
          <p className="text-[13px] text-ink-3">Accept to confirm you will carry this leg.</p>
          <GlassActionButton material="tinted" className="self-start bg-midnight text-white dark:bg-cyan dark:text-midnight" pendingLabel="Accepting" successLabel="Accepted" onAction={() => api.action(s.id, 'accept_leg', {})}>
            Accept assignment
          </GlassActionButton>
        </div>,
      )
    const pick = mine('pickup') ?? mine('direct')
    if (pick && s.status === 'pickup_scheduled' && pick.status === 'accepted')
      parts.push(<Handover key="pickup" shipment={s} label={`Collect from ${participants?.seller?.business_name ?? 'the seller'}`} slideLabel="Slide to confirm pickup"
        onConfirm={(p) => api.action(s.id, 'pickup', p, 'pickup_scheduled')} />)
    const lh = mine('linehaul')
    if (lh && s.status === 'dispatched')
      parts.push(<GlassActionButton key="transit" material="tinted" className="bg-midnight text-white dark:bg-cyan dark:text-midnight" pendingLabel="Starting" successLabel="In transit" onAction={() => api.action(s.id, 'start_transit', {}, 'dispatched')}>Start interstate transit</GlassActionButton>)
    const lm = mine('last_mile') ?? mine('direct')
    const readyForLastMile = lm && lm.status !== 'assigned' &&
      ((s.route_type === 'direct' && s.status === 'picked_up') || (s.route_type === 'single_hub' && s.status === 'at_origin_hub') || (s.route_type === 'multi_hub' && s.status === 'at_destination_hub'))
    if (readyForLastMile) {
      if (s.route_type === 'direct')
        parts.push(<GlassActionButton key="ofd" material="tinted" className="bg-midnight text-white dark:bg-cyan dark:text-midnight" pendingLabel="Updating" successLabel="Out for delivery" onAction={() => api.action(s.id, 'out_for_delivery', {}, 'picked_up')}>Start delivery to customer</GlassActionButton>)
      else
        parts.push(<Handover key="ofd" shipment={s} label="Collect from the hub for delivery" slideLabel="Slide to confirm collection" onConfirm={(p) => api.action(s.id, 'out_for_delivery', p, s.status)} />)
    }
    if (lm && s.status === 'out_for_delivery') parts.push(<Deliver key="deliver" shipment={s} />)
    if (myLegs.some((l) => l.status === 'in_progress')) tools.push(<NoteDialog key="tu" shipment={s} action="transit_update" title="Post a transit update" trigger="Post update" />)
    if (myLegs.some((l) => l.status === 'accepted' || l.status === 'in_progress')) tools.push(<LocationReport key="loc" shipment={s} />)
    if (active) tools.push(<DelayControls key="delay" shipment={s} />)
    tools.push(<NoteDialog key="note" shipment={s} action="add_note" title="Add a delivery note" trigger="Add note" />)
  }

  // ---------------------------------------------------------------- hub operator
  if (role === 'hub_operator') {
    const atOrigin = s.origin_hub_id && myHubs.includes(s.origin_hub_id)
    const atDest = s.destination_hub_id && myHubs.includes(s.destination_hub_id)
    if (atOrigin && s.status === 'picked_up')
      parts.push(<Handover key="recv" shipment={s} label="Receive at your hub" slideLabel="Slide to confirm arrival" onConfirm={(p) => api.action(s.id, 'hub_receive', p, 'picked_up')} />)
    if (atDest && (s.status === 'in_transit' || s.status === 'dispatched'))
      parts.push(<Handover key="recv2" shipment={s} label="Receive at destination hub" slideLabel="Slide to confirm arrival" onConfirm={(p) => api.action(s.id, 'hub_receive', p, s.status)} />)
    if (atOrigin && s.status === 'at_origin_hub' && s.route_type === 'multi_hub') {
      const l = leg('linehaul')
      const lp = participants?.legs.find((x) => x.leg_type === 'linehaul')
      parts.push(
        l?.partner_id && l.status !== 'assigned'
          ? <Handover key="disp" shipment={s} label={`Dispatch with ${lp?.partner_name ?? 'the interstate partner'}`} slideLabel="Slide to confirm dispatch" onConfirm={(p) => api.action(s.id, 'hub_dispatch', p, 'at_origin_hub')} />
          : <Notice key="wait" tone="warn" title="Not ready to dispatch">{l?.partner_id ? 'The interstate partner has not accepted the assignment yet.' : 'The coordinator has not assigned an interstate partner yet.'}</Notice>,
      )
    }
    if (active) tools.push(<DelayControls key="delay" shipment={s} />)
    tools.push(<IssueReport key="issue" shipment={s} />)
    tools.push(<NoteDialog key="note" shipment={s} action="add_note" title="Add a hub note" trigger="Add note" />)
  }

  // ---------------------------------------------------------------- customer / seller
  if (role === 'customer' && s.customer_id === uid) {
    if (s.status === 'awaiting_receipt_confirmation')
      parts.push(
        <div key="rc" className="flex flex-col gap-3 rounded-2xl border border-line bg-panel-2 p-4">
          <h3 className="text-[15px] font-[650]">Did you receive all {s.package_count} packages?</h3>
          <p className="text-[13px] text-ink-3">Confirm only after checking the delivery. If something is wrong, report an issue instead.</p>
          <GlassSlideToConfirm size="md" fillClassName="bg-emerald text-white" pendingLabel="Confirming" successLabel="Receipt confirmed"
            onConfirm={() => api.action(s.id, 'confirm_receipt', {}, 'awaiting_receipt_confirmation')}>
            Slide to confirm receipt
          </GlassSlideToConfirm>
        </div>,
      )
    tools.push(<IssueReport key="issue" shipment={s} />)
  }
  if (role === 'seller') {
    if (s.status === 'pending_approval')
      tools.push(
        <ActionDialog key="cancel" trigger="Withdraw request" title="Withdraw This Request?" confirmLabel="Withdraw Request" onConfirm={() => api.action(s.id, 'cancel', { reason: 'Withdrawn by seller' }, 'pending_approval')} />,
      )
    if (s.status !== 'pending_approval') tools.push(<IssueReport key="issue" shipment={s} />)
  }

  if (!parts.length && !tools.length) return null
  return (
    <section className="rounded-2xl border border-line bg-panel p-4" aria-label="Actions">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-[14px] font-[650]">Your next step</h2>
        <span className="text-[12.5px] text-ink-3">Now: {STATUS_LABEL[s.status]}</span>
      </div>
      {parts.length ? <div className="flex flex-col gap-3">{parts}</div> : <p className="text-[14px] text-ink-3">Nothing waits on you for this shipment right now.</p>}
      {tools.length > 0 && <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">{tools}</div>}
    </section>
  )
}
