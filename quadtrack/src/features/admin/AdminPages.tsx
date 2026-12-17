import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useHubs, useShipments } from '@/hooks/useData'
import { useLiveQuery } from '@/hooks/useRealtime'
import { api } from '@/services/api'
import { downloadCsv, errorText, fmtAgo, fmtDateTime } from '@/lib/format'
import { ACTIVE_STATUSES, isOverdue, MOVING_STATUSES, ROLE_LABEL, VERIFICATION_LABEL, VERIFICATION_TONE } from '@/lib/status'
import { PIN_RE, STATE_OPTIONS } from '@/lib/india'
import { ActionDialog } from '@/components/ActionDialog'
import { DL, Empty, Figures, Notice, PageHeader, Panel, Pill, SelectField, Skeleton, Table, TextArea, TextField } from '@/components/ui'
import { ShipmentTable } from '@/components/shipments/ShipmentTable'
import type { AppRole, AuditLog, DeliveryPartner, Hub, OutboxItem, Seller, SellerDocument, TrackingEvent } from '@/types/app'

type DirectoryRow = { id: string; email: string; full_name: string; phone: string | null; role: AppRole | null; account_status: string; created_at: string; email_confirmed: boolean; last_sign_in_at: string | null }

function useDirectory() {
  return useLiveQuery<DirectoryRow[]>(async () => ((await api.userDirectory()) ?? []) as DirectoryRow[], ['sellers', 'delivery_partners'])
}
function useSellers() {
  return useLiveQuery<Seller[]>(async () => (await supabase.from('sellers').select('*').order('created_at', { ascending: false })).data ?? [], ['sellers'])
}
function usePartners() {
  return useLiveQuery<DeliveryPartner[]>(async () => (await supabase.from('delivery_partners').select('*').order('created_at', { ascending: false })).data ?? [], ['delivery_partners'])
}

/* ================================================================ live activity feed */

function LiveActivity() {
  const ships = useShipments()
  const events = useLiveQuery<TrackingEvent[]>(async () => (await supabase.from('tracking_events').select('*').order('created_at', { ascending: false }).limit(12)).data ?? [], ['tracking_events'])
  const tid = (id: string) => ships.data?.find((s) => s.id === id)?.tracking_id
  return (
    <Panel title="Live shipment activity" actions={<span className="text-[12px] text-ink-3">Connection status is in the top bar</span>}>
      {(events.data ?? []).length === 0 ? <p className="text-[14px] text-ink-3">No activity yet. Events appear here the moment anyone records them.</p> : (
        <ol className="space-y-3">
          {(events.data ?? []).map((e) => (
            <li key={e.id} className="grid grid-cols-[auto_1fr] gap-x-3 text-[13.5px]">
              <span className="mt-1.5 size-2 rounded-full bg-cyan" />
              <div>
                <Link to={`/shipments/${tid(e.shipment_id)}`} className="wide text-[12px] font-[700] underline">{tid(e.shipment_id) ?? '…'}</Link> {e.message}
                <div className="text-[12px] text-ink-3">{fmtAgo(e.created_at)}{e.actor_role ? ` · ${ROLE_LABEL[e.actor_role]}` : ''}</div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}

/* ================================================================ admin: operations centre */

export function AdminDashboard() {
  const ships = useShipments()
  const hubs = useHubs()
  const sellers = useSellers()
  const partners = usePartners()
  const all = ships.data ?? []
  const pendingS = (sellers.data ?? []).filter((s) => s.status === 'pending' || s.status === 'under_review').length
  const pendingP = (partners.data ?? []).filter((s) => s.status === 'pending' || s.status === 'under_review').length
  const exceptions = all.filter((s) => (s.is_delayed || s.has_open_issue || s.integrity_flag || isOverdue(s)) && ACTIVE_STATUSES.includes(s.status))
  return (
    <div>
      <PageHeader title="Operations centre" sub="Every shipment, queue and exception across the network, live." />
      <Figures loading={ships.loading && !ships.data} items={[
        { label: 'Total shipments', value: all.length },
        { label: 'Pending requests', value: all.filter((s) => s.status === 'pending_approval').length, tone: 'warn' },
        { label: 'Approved', value: all.filter((s) => s.status === 'approved' || s.status === 'pickup_scheduled').length },
        { label: 'Picked up', value: all.filter((s) => s.status === 'picked_up').length, tone: 'live' },
        { label: 'In transit', value: all.filter((s) => MOVING_STATUSES.includes(s.status)).length, tone: 'live' },
        { label: 'Delivered', value: all.filter((s) => s.status === 'delivered').length, tone: 'good' },
        { label: 'Delayed', value: all.filter((s) => s.is_delayed).length, tone: 'warn' },
      ]} />
      <div className="mb-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel pad={false} title={`Exceptions (${exceptions.length})`} actions={<Link className="text-[13px] underline" to="/shipments">All shipments</Link>}>
          <ShipmentTable rows={exceptions} hubs={hubs.data ?? []} empty={<div className="p-4"><Empty title="No open exceptions">Delays, reported issues, integrity warnings and overdue shipments appear here.</Empty></div>} />
        </Panel>
        <div className="flex flex-col gap-5">
          <Panel title="Verification queues" actions={<Link className="text-[13px] underline" to="/admin/verifications">Review</Link>}>
            <DL items={[['Sellers waiting', <strong key="s">{pendingS}</strong>], ['Delivery partners waiting', <strong key="p">{pendingP}</strong>]]} />
          </Panel>
          <LiveActivity />
        </div>
      </div>
    </div>
  )
}

/* ================================================================ super admin */

export function SuperAdminDashboard() {
  const dir = useDirectory()
  const ships = useShipments()
  const sellers = useSellers()
  const partners = usePartners()
  const rows = dir.data ?? []
  const count = (r: AppRole) => rows.filter((u) => u.role === r).length
  const all = ships.data ?? []
  return (
    <div>
      <PageHeader title="Platform overview" sub="Accounts, verification and shipment volume across QUADTRACK." />
      <Figures loading={dir.loading && !dir.data} items={[
        { label: 'Registered users', value: rows.length },
        { label: 'Verified sellers', value: (sellers.data ?? []).filter((s) => s.status === 'approved').length, tone: 'good' },
        { label: 'Administrators', value: count('admin') + count('super_admin') },
        { label: 'Coordinators', value: count('coordinator') },
        { label: 'Hub operators', value: count('hub_operator') },
        { label: 'Delivery partners', value: count('delivery_partner') },
        { label: 'Customers', value: count('customer') },
        { label: 'Pending verification', value: [...(sellers.data ?? []), ...(partners.data ?? [])].filter((x) => x.status === 'pending' || x.status === 'under_review').length, tone: 'warn' },
      ]} />
      <Figures items={[
        { label: 'Shipments', value: all.length },
        { label: 'Active', value: all.filter((s) => ACTIVE_STATUSES.includes(s.status)).length, tone: 'live' },
        { label: 'Delivered', value: all.filter((s) => s.status === 'delivered').length, tone: 'good' },
        { label: 'Exceptions', value: all.filter((s) => s.is_delayed || s.has_open_issue || s.integrity_flag).length, tone: 'bad' },
      ]} />
      <div className="grid gap-5 lg:grid-cols-2">
        <LiveActivity />
        <Panel title="Newest accounts" actions={<Link className="text-[13px] underline" to="/admin/users">Manage users</Link>}>
          <ul className="divide-y divide-line text-[13.5px]">
            {rows.slice(0, 8).map((u) => (
              <li key={u.id} className="flex justify-between gap-2 py-2"><span className="truncate">{u.full_name || u.email}</span><span className="text-ink-3">{u.role ? ROLE_LABEL[u.role] : '—'} · {fmtAgo(u.created_at)}</span></li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}

/* ================================================================ verifications */

function SellerReview({ s }: { s: Seller }) {
  const docs = useLiveQuery<SellerDocument[]>(async () => (await supabase.from('seller_documents').select('*').eq('seller_id', s.id)).data ?? [], ['sellers'], [s.id])
  const [reason, setReason] = useState('')
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[15px] font-[650]">{s.business_name} {s.is_demo && <span className="text-[12px] text-ink-3">(demo)</span>}</div>
          <div className="text-[13px] text-ink-3">{s.representative_name} · {s.email} · {s.phone} · applied {fmtAgo(s.created_at)}</div>
        </div>
        <Pill tone={VERIFICATION_TONE[s.status]}>{VERIFICATION_LABEL[s.status]}</Pill>
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <DL items={[
          ['Address', `${s.address}, ${s.city}, ${s.state} ${s.pin_code}`],
          ['Pickup', `${s.pickup_address}, ${s.pickup_city}, ${s.pickup_state} ${s.pickup_pin_code}`],
          ['Registration', s.registration_number],
          ['GSTIN', s.gstin],
        ]} />
        <div>
          <div className="mb-1 text-[13px] text-ink-3">Documents (private; links expire in 5 minutes)</div>
          {(docs.data ?? []).length ? (
            <ul className="space-y-1 text-[13.5px]">
              {(docs.data ?? []).map((d) => (
                <li key={d.id}><button className="underline" onClick={async () => window.open(await api.signedUrl('seller-documents', d.storage_path), '_blank', 'noopener')}>{d.doc_type.replace(/_/g, ' ')}: {d.file_name}</button></li>
              ))}
            </ul>
          ) : <p className="text-[13.5px] text-ink-3">None uploaded.</p>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {s.status !== 'approved' && <GlassActionButton material="tinted" className="bg-emerald text-white" pendingLabel="Approving" successLabel="Approved" onAction={() => api.reviewSeller(s.id, 'approved')}>Approve seller</GlassActionButton>}
        {s.status === 'pending' && <GlassButton onClick={() => api.reviewSeller(s.id, 'under_review')}>Mark under review</GlassButton>}
        {s.status !== 'rejected' && s.status !== 'approved' && (
          <ActionDialog trigger="Reject" title={`Reject ${s.business_name}?`} description="The seller sees your reason and can resubmit." confirmLabel="Reject Application" onOpen={() => setReason('')} onConfirm={() => api.reviewSeller(s.id, 'rejected', reason)}>
            <TextArea label="Reason" required value={reason} onChange={setReason} />
          </ActionDialog>
        )}
        {s.status === 'approved' && (
          <ActionDialog trigger="Suspend" title={`Suspend ${s.business_name}?`} description="They can no longer create shipments. Existing shipments continue." confirmLabel="Suspend Seller" onOpen={() => setReason('')} onConfirm={() => api.reviewSeller(s.id, 'suspended', reason)}>
            <TextArea label="Reason" required value={reason} onChange={setReason} />
          </ActionDialog>
        )}
        {s.status === 'suspended' && <GlassButton onClick={() => api.reviewSeller(s.id, 'approved')}>Reinstate</GlassButton>}
      </div>
    </div>
  )
}

function PartnerReview({ p }: { p: DeliveryPartner }) {
  const [reason, setReason] = useState('')
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[15px] font-[650]">{p.full_name}</div>
          <div className="text-[13px] text-ink-3">{p.phone} · {p.vehicle_type.replace('_', ' ')}{p.vehicle_number ? ` ${p.vehicle_number}` : ''} · {p.service_area} · applied {fmtAgo(p.created_at)}</div>
        </div>
        <Pill tone={VERIFICATION_TONE[p.status]}>{VERIFICATION_LABEL[p.status]}</Pill>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {p.status !== 'approved' && <GlassActionButton material="tinted" className="bg-emerald text-white" pendingLabel="Approving" successLabel="Approved" onAction={() => api.reviewPartner(p.id, 'approved')}>Approve partner</GlassActionButton>}
        {p.status !== 'rejected' && p.status !== 'approved' && (
          <ActionDialog trigger="Reject" title={`Reject ${p.full_name}?`} confirmLabel="Reject Application" onOpen={() => setReason('')} onConfirm={() => api.reviewPartner(p.id, 'rejected', reason)}>
            <TextArea label="Reason" required value={reason} onChange={setReason} />
          </ActionDialog>
        )}
        {p.status === 'approved' && (
          <ActionDialog trigger="Suspend" title={`Suspend ${p.full_name}?`} description="They receive no new assignments." confirmLabel="Suspend Partner" onOpen={() => setReason('')} onConfirm={() => api.reviewPartner(p.id, 'suspended', reason)}>
            <TextArea label="Reason" required value={reason} onChange={setReason} />
          </ActionDialog>
        )}
        {p.status === 'suspended' && <GlassButton onClick={() => api.reviewPartner(p.id, 'approved')}>Reinstate</GlassButton>}
      </div>
    </div>
  )
}

export function Verifications() {
  const sellers = useSellers()
  const partners = usePartners()
  const [tab, setTab] = useState<'sellers' | 'partners'>('sellers')
  const [show, setShow] = useState<'waiting' | 'all'>('waiting')
  const waiting = (x: { status: string }) => show === 'all' || x.status === 'pending' || x.status === 'under_review'
  const s = (sellers.data ?? []).filter(waiting)
  const p = (partners.data ?? []).filter(waiting)
  return (
    <div className="max-w-5xl">
      <PageHeader title="Verifications" sub="Only approved sellers can create shipments, and only approved partners receive assignments." />
      <div className="mb-4 flex flex-wrap gap-3">
        <GlassTabs aria-label="Queue" value={tab} onValueChange={setTab} options={[{ value: 'sellers', label: `Sellers (${s.length})` }, { value: 'partners', label: `Delivery partners (${p.length})` }]} />
        <GlassTabs aria-label="Show" value={show} onValueChange={setShow} options={[{ value: 'waiting', label: 'Waiting' }, { value: 'all', label: 'All' }]} />
      </div>
      {sellers.loading && !sellers.data ? <Skeleton /> : (
        <div className="flex flex-col gap-3">
          {tab === 'sellers' && (s.length ? s.map((x) => <SellerReview key={x.id} s={x} />) : <Empty title="No seller applications waiting">New applications appear here as soon as they are submitted.</Empty>)}
          {tab === 'partners' && (p.length ? p.map((x) => <PartnerReview key={x.id} p={x} />) : <Empty title="No partner applications waiting" />)}
        </div>
      )}
    </div>
  )
}

/* ================================================================ users & roles */

const ASSIGNABLE: AppRole[] = ['admin', 'coordinator', 'hub_operator', 'delivery_partner', 'seller', 'customer']

export function UsersPage() {
  const { role: myRole, session } = useAuth()
  const dir = useDirectory()
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState('any')
  const rows = (dir.data ?? []).filter((u) => (roleFilter === 'any' || u.role === roleFilter) && (!q || `${u.email} ${u.full_name}`.toLowerCase().includes(q.toLowerCase())))
  const [target, setTarget] = useState<AppRole>('coordinator')
  const [reason, setReason] = useState('')
  const canTouch = (u: DirectoryRow) => u.id !== session?.user.id && u.role !== 'super_admin' && (myRole === 'super_admin' || u.role !== 'admin')
  const options = ASSIGNABLE.filter((r) => myRole === 'super_admin' || r !== 'admin')
  return (
    <div>
      <PageHeader title="Users & roles" sub={myRole === 'super_admin' ? 'You can grant every role except Super Admin, which is provisioned on the server.' : 'You can assign operational roles. Only the Super Admin manages administrators.'}
        actions={<GlassButton onClick={() => downloadCsv('quadtrack-users.csv', rows.map((u) => ({ email: u.email, name: u.full_name, role: u.role, status: u.account_status, verified: u.email_confirmed, created: u.created_at })))}>Export CSV</GlassButton>} />
      <Notice tone="info" title="Adding staff">
        New coordinators, hub operators and administrators sign up as customers first (or are created by the provisioning script), then you change their role here. Nobody can choose a staff role during sign-up.
      </Notice>
      <div className="my-4 grid gap-3 sm:grid-cols-[1fr_240px]">
        <label className="flex flex-col gap-1.5"><span className="px-1 text-[13px] font-[600] text-ink-2">Search</span><input className="qt-field h-12" placeholder="Name or email" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <SelectField label="Role" value={roleFilter} onChange={setRoleFilter} options={[{ value: 'any', label: 'All roles' }, ...(Object.keys(ROLE_LABEL) as AppRole[]).map((r) => ({ value: r, label: ROLE_LABEL[r] }))]} />
      </div>
      <Panel pad={false} title={`${rows.length} accounts`}>
        {dir.loading && !dir.data ? <div className="p-4"><Skeleton /></div> : (
          <Table head={['Person', 'Role', 'Status', 'Email verified', 'Last sign-in', '']}>
            {rows.map((u) => (
              <tr key={u.id}>
                <td><div className="font-[600]">{u.full_name || '—'}</div><div className="text-[12.5px] text-ink-3">{u.email}</div></td>
                <td>{u.role ? ROLE_LABEL[u.role] : '—'}</td>
                <td><Pill tone={u.account_status === 'active' ? 'good' : 'bad'}>{u.account_status === 'active' ? 'Active' : 'Suspended'}</Pill></td>
                <td>{u.email_confirmed ? 'Yes' : 'No'}</td>
                <td className="text-ink-3">{u.last_sign_in_at ? fmtAgo(u.last_sign_in_at) : 'Never'}</td>
                <td>
                  {canTouch(u) && (
                    <div className="flex flex-wrap justify-end gap-2">
                      <ActionDialog trigger="Change role" triggerProps={{ size: 'sm' }} title={`Change Role for ${u.full_name || u.email}`}
                        description="The change applies the next time they load the app. It is written to the audit log." confirmLabel="Change Role"
                        onOpen={() => setTarget(u.role === 'customer' ? 'coordinator' : 'customer')} onConfirm={() => api.setRole(u.id, target).then(() => dir.reload())}>
                        <SelectField label="New role" value={target} onChange={(v) => setTarget(v as AppRole)} options={options.map((r) => ({ value: r, label: ROLE_LABEL[r], disabled: r === u.role }))} />
                        {target === 'seller' && <p className="text-[13px] text-ink-3">They will need to complete a seller application before creating shipments.</p>}
                      </ActionDialog>
                      {u.account_status === 'active' ? (
                        <ActionDialog trigger="Suspend" triggerProps={{ size: 'sm' }} title={`Suspend ${u.full_name || u.email}?`} description="They keep their sign-in but cannot see or change anything until reactivated." confirmLabel="Suspend Account"
                          onOpen={() => setReason('')} onConfirm={() => api.setAccountStatus(u.id, 'suspended', reason).then(() => dir.reload())}>
                          <TextArea label="Reason" required value={reason} onChange={setReason} />
                        </ActionDialog>
                      ) : (
                        <GlassActionButton size="sm" pendingLabel="Reactivating" successLabel="Active" onAction={() => api.setAccountStatus(u.id, 'active').then(() => dir.reload())}>Reactivate</GlassActionButton>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  )
}

/* ================================================================ hubs */

function HubForm({ hub, operators, onSaved }: { hub?: Hub; operators: DirectoryRow[]; onSaved: () => void }) {
  const blank = { id: '', hub_code: '', name: '', address: '', city: '', state: '', pin_code: '', operator_id: '', is_active: true, is_demo: false }
  const [f, setF] = useState<typeof blank>(blank)
  const set = (k: keyof typeof blank) => (v: string | boolean) => setF((p) => ({ ...p, [k]: v }))
  return (
    <ActionDialog wide trigger={hub ? 'Edit' : 'Add hub'} triggerProps={hub ? { size: 'sm' } : { material: 'tinted', className: 'bg-midnight text-white dark:bg-cyan dark:text-midnight' }}
      title={hub ? `Edit ${hub.name}` : 'Add Distribution Hub'} confirmLabel="Save Hub"
      onOpen={() => setF(hub ? { id: hub.id, hub_code: hub.hub_code, name: hub.name, address: hub.address, city: hub.city, state: hub.state, pin_code: hub.pin_code, operator_id: hub.operator_id ?? '', is_active: hub.is_active, is_demo: hub.is_demo } : blank)}
      onConfirm={async () => {
        if (!PIN_RE.test(f.pin_code)) throw new Error('Enter a 6-digit PIN code.')
        await api.upsertHub(f)
        onSaved()
      }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Hub code" name="hub_code" required placeholder="KA-BLR-01" value={f.hub_code} onChange={(v) => set('hub_code')(v.toUpperCase())} />
        <TextField label="Hub name" name="name" required value={f.name} onChange={set('name')} />
        <TextField label="Address" name="address" required className="sm:col-span-2" value={f.address} onChange={set('address')} />
        <TextField label="City" name="city" required value={f.city} onChange={set('city')} />
        <TextField label="PIN code" name="pin_code" required value={f.pin_code} onChange={set('pin_code')} />
        <SelectField label="State" value={f.state || null} onChange={set('state')} options={STATE_OPTIONS} />
        <SelectField label="Hub operator" value={f.operator_id || 'none'} onChange={(v) => set('operator_id')(v === 'none' ? '' : v)}
          options={[{ value: 'none', label: 'Not assigned' }, ...operators.map((o) => ({ value: o.id, label: o.full_name || o.email }))]} />
        <div className="sm:col-span-2"><Switch label="Active" description="Inactive hubs cannot be chosen for new routes" checked={f.is_active} onChange={(v: boolean) => set('is_active')(v)} /></div>
      </div>
    </ActionDialog>
  )
}

export function HubsPage() {
  const hubs = useLiveQuery<Hub[]>(async () => (await supabase.from('hubs').select('*').order('state')).data ?? [], [])
  const dir = useDirectory()
  const ships = useShipments()
  const operators = (dir.data ?? []).filter((u) => u.role === 'hub_operator')
  const name = (id: string | null) => operators.find((o) => o.id === id)?.full_name ?? (id ? 'Unknown' : 'Not assigned')
  return (
    <div>
      <PageHeader title="Distribution hubs" sub="Hubs marked as demonstration use fictional addresses." actions={<HubForm operators={operators} onSaved={() => hubs.reload()} />} />
      {operators.length === 0 && <div className="mb-4"><Notice tone="warn">No account has the Hub Operator role yet. Assign it in Users & roles, then choose the operator here.</Notice></div>}
      <Panel pad={false}>
        {hubs.loading && !hubs.data ? <div className="p-4"><Skeleton /></div> : (
          <Table head={['Hub', 'Location', 'Operator', 'Shipments', 'Status', '']}>
            {(hubs.data ?? []).map((h) => (
              <tr key={h.id}>
                <td><div className="font-[600]">{h.name}</div><div className="wide text-[12px] text-ink-3">{h.hub_code}{h.is_demo && ' · demo'}</div></td>
                <td>{h.city}, {h.state} {h.pin_code}</td>
                <td>{name(h.operator_id)}</td>
                <td>{(ships.data ?? []).filter((s) => s.origin_hub_id === h.id || s.destination_hub_id === h.id).length}</td>
                <td><Pill tone={h.is_active ? 'good' : 'neutral'}>{h.is_active ? 'Active' : 'Inactive'}</Pill></td>
                <td className="text-right"><HubForm hub={h} operators={operators} onSaved={() => hubs.reload()} /></td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  )
}

/* ================================================================ audit */

export function AuditPage() {
  const logs = useLiveQuery<AuditLog[]>(async () => (await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(300)).data ?? [], [])
  const dir = useDirectory()
  const who = (id: string | null) => (id ? dir.data?.find((u) => u.id === id)?.email ?? id.slice(0, 8) : 'Server')
  return (
    <div>
      <PageHeader title="Audit log" sub="Administrative actions, newest first. Entries cannot be edited or deleted."
        actions={<GlassButton onClick={() => downloadCsv('quadtrack-audit.csv', (logs.data ?? []).map((l) => ({ at: l.created_at, actor: who(l.actor_id), action: l.action, entity: l.entity, entity_id: l.entity_id, details: JSON.stringify(l.details) })))}>Export CSV</GlassButton>} />
      <Panel pad={false}>
        {logs.loading && !logs.data ? <div className="p-4"><Skeleton /></div> : (logs.data ?? []).length === 0 ? <div className="p-4"><Empty title="Nothing recorded yet" /></div> : (
          <Table head={['When', 'Who', 'Action', 'Record', 'Details']}>
            {(logs.data ?? []).map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap">{fmtDateTime(l.created_at)}</td>
                <td>{who(l.actor_id)}</td>
                <td className="font-[600]">{l.action.replace(/_/g, ' ')}</td>
                <td>{l.entity}</td>
                <td className="max-w-md truncate text-[12.5px] text-ink-3" title={JSON.stringify(l.details)}>{JSON.stringify(l.details)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  )
}

/* ================================================================ email */

export function EmailPage() {
  const outbox = useLiveQuery<OutboxItem[]>(async () => (await supabase.from('notification_outbox').select('*').order('created_at', { ascending: false }).limit(200)).data ?? [], [])
  const [result, setResult] = useState<{ tone: 'good' | 'warn' | 'bad'; text: string } | null>(null)
  const rows = outbox.data ?? []
  const counts = useMemo(() => ({
    pending: rows.filter((r) => r.status === 'pending').length,
    accepted: rows.filter((r) => r.status === 'accepted').length,
    failed: rows.filter((r) => r.status === 'failed').length,
  }), [rows])
  return (
    <div>
      <PageHeader title="Email delivery" sub="Shipment emails are queued here by the database and sent by a server function through Brevo. In-app notifications work whether or not email is configured."
        actions={
          <GlassActionButton material="tinted" className="bg-midnight text-white dark:bg-cyan dark:text-midnight" pendingLabel="Sending" successLabel="Done" resetAfter={2000}
            onAction={async () => {
              setResult(null)
              try {
                const r = await api.processEmailOutbox()
                setResult(r.configured
                  ? { tone: r.failed ? 'warn' : 'good', text: `Processed ${r.processed}: ${r.accepted} accepted by Brevo, ${r.failed} failed.` }
                  : { tone: 'warn', text: r.message ?? 'Email delivery is not configured. Set BREVO_API_KEY and EMAIL_FROM in the function secrets.' })
                await outbox.reload()
              } catch (e) {
                setResult({ tone: 'bad', text: `The email function could not be reached: ${errorText(e)}` })
                throw e
              }
            }}>
            Send queued emails
          </GlassActionButton>
        } />
      {result && <div className="mb-4"><Notice tone={result.tone}>{result.text}</Notice></div>}
      <Figures items={[{ label: 'Queued', value: counts.pending, tone: 'warn' }, { label: 'Accepted by provider', value: counts.accepted, tone: 'good', hint: 'Brevo accepted the message. Inbox delivery is not confirmed.' }, { label: 'Failed', value: counts.failed, tone: 'bad' }]} />
      <Panel pad={false}>
        {rows.length === 0 ? <div className="p-4"><Empty title="No emails queued yet">Approvals, pickups, dispatches, delays, out-for-delivery and deliveries queue one email each for the seller and the customer.</Empty></div> : (
          <Table head={['Queued', 'Template', 'To', 'Status', 'Attempts', 'Provider ID / error']}>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">{fmtDateTime(r.created_at)}</td>
                <td>{r.template.replace(/_/g, ' ')}</td>
                <td>{r.recipient_email}</td>
                <td><Pill tone={r.status === 'accepted' ? 'good' : r.status === 'failed' ? 'bad' : r.status === 'skipped' ? 'neutral' : 'warn'}>{r.status === 'accepted' ? 'Accepted' : r.status[0].toUpperCase() + r.status.slice(1)}</Pill></td>
                <td>{r.attempts}</td>
                <td className="max-w-xs truncate text-[12.5px] text-ink-3" title={r.last_error ?? r.provider_message_id ?? ''}>{r.provider_message_id ?? r.last_error ?? '—'}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  )
}

/* ================================================================ settings (super admin) */

export function SettingsPage() {
  const settings = useLiveQuery(async () => (await supabase.from('app_settings').select('*').order('key')).data ?? [], [])
  const get = (k: string) => settings.data?.find((s) => s.key === k)?.value
  const [banner, setBanner] = useState<string | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const save = async (key: string, value: unknown) => {
    setErr(null)
    try { await api.updateSetting(key, value); await settings.reload() } catch (e) { setErr(errorText(e)); throw e }
  }
  if (settings.loading && !settings.data) return <Skeleton />
  return (
    <div className="max-w-3xl">
      <PageHeader title="Application settings" sub="Each change is written to the audit log." />
      {err && <div className="mb-4"><Notice tone="bad">{err}</Notice></div>}
      <div className="flex flex-col gap-5">
        <Panel title="Notifications">
          <Switch label="Queue shipment emails" description="Off: only in-app notifications are created" checked={get('email_notifications_enabled') === true} onChange={(v: boolean) => save('email_notifications_enabled', v)} />
        </Panel>
        <Panel title="Sign-up">
          <Switch label="Allow delivery partner applications" description="Shows the Delivery partner tab on the sign-up page" checked={get('allow_public_partner_signup') === true} onChange={(v: boolean) => save('allow_public_partner_signup', v)} />
        </Panel>
        <Panel title="Notice to every signed-in user">
          <div className="flex flex-col gap-3">
            <TextArea label="Message (leave empty for none)" value={banner ?? String(get('maintenance_banner') ?? '')} onChange={setBanner} rows={2} />
            <GlassActionButton className="self-start" pendingLabel="Saving" successLabel="Saved" resetAfter={1500} onAction={() => save('maintenance_banner', banner ?? '')}>Save notice</GlassActionButton>
          </div>
        </Panel>
        <Panel title="Tracking link stored for reference">
          <div className="flex flex-col gap-3">
            <TextField label="Tracking base URL" name="tracking_base_url" value={url ?? String(get('tracking_base_url') ?? '')} onChange={setUrl} hint="QR labels use VITE_TRACKING_BASE_URL from the app's environment; keep this in step with it for the record." />
            <GlassActionButton className="self-start" pendingLabel="Saving" successLabel="Saved" resetAfter={1500} onAction={() => save('tracking_base_url', url ?? '')}>Save</GlassActionButton>
          </div>
        </Panel>
      </div>
    </div>
  )
}

