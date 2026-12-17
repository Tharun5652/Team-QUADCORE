import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import { PlusSignIcon, Upload04Icon } from '@hugeicons/core-free-icons'
import { GlassActionButton, GlassButton } from '@/components/liquid-glass'
import { GlassDateReel } from '@/components/liquid-glass/glass-date-reel'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useHubs, useShipments } from '@/hooks/useData'
import { useLiveQuery } from '@/hooks/useRealtime'
import { api } from '@/services/api'
import { errorText, fmtDateTime } from '@/lib/format'
import { EMAIL_RE, GSTIN_RE, PAPER_SIZES, PAPER_TYPES, PHONE_RE, PIN_RE, STATE_OPTIONS } from '@/lib/india'
import { ACTIVE_STATUSES, VERIFICATION_LABEL, VERIFICATION_TONE } from '@/lib/status'
import { DL, Empty, Figures, Notice, PageHeader, Panel, Pill, SelectField, Skeleton, TextArea, TextField } from '@/components/ui'
import { ShipmentTable } from '@/components/shipments/ShipmentTable'
import type { Seller, SellerDocument } from '@/types/app'

function useMySeller() {
  const { session } = useAuth()
  return useLiveQuery<Seller | null>(
    async () => (await supabase.from('sellers').select('*').eq('id', session?.user.id ?? '').maybeSingle()).data,
    ['sellers'],
    [session?.user.id],
  )
}

function VerificationBanner({ seller }: { seller: Seller | null }) {
  if (!seller) return <Notice tone="warn" title="Complete your seller application">We need your business details before an administrator can verify you. <Link className="underline" to="/seller/profile">Open the application</Link>.</Notice>
  if (seller.status === 'approved') return null
  const text: Record<string, string> = {
    pending: 'Your application is waiting for an administrator. You can create shipments once it is approved.',
    under_review: 'An administrator is reviewing your application.',
    rejected: `Your application was rejected: ${seller.rejection_reason ?? 'no reason given'}. Update it and submit again from your business profile.`,
    suspended: `Your seller account is suspended: ${seller.rejection_reason ?? ''}. Contact the QUADTRACK administrators.`,
  }
  return <Notice tone={VERIFICATION_TONE[seller.status]} title={VERIFICATION_LABEL[seller.status]}>{text[seller.status]}</Notice>
}

export function SellerDashboard() {
  const seller = useMySeller()
  const ships = useShipments()
  const hubs = useHubs()
  const rows = ships.data ?? []
  const approved = seller.data?.status === 'approved'
  return (
    <div>
      <PageHeader
        title={seller.data?.business_name ?? 'Seller overview'}
        sub="Your paper shipments, from request to the customer's confirmation."
        actions={approved && <GlassButton asChild material="tinted" className="bg-midnight text-white dark:bg-cyan dark:text-midnight" icon={<HugeiconsIcon icon={PlusSignIcon} />} iconPosition="start"><Link to="/seller/new">New shipment</Link></GlassButton>}
      />
      {!seller.loading && <div className="mb-5"><VerificationBanner seller={seller.data} /></div>}
      <Figures loading={ships.loading && !ships.data} items={[
        { label: 'Pending approval', value: rows.filter((s) => s.status === 'pending_approval').length, tone: 'warn' },
        { label: 'Active', value: rows.filter((s) => ACTIVE_STATUSES.includes(s.status)).length, tone: 'live' },
        { label: 'Delivered', value: rows.filter((s) => s.status === 'delivered').length, tone: 'good' },
        { label: 'Delayed', value: rows.filter((s) => s.is_delayed).length, tone: 'warn' },
        { label: 'Rejected', value: rows.filter((s) => s.status === 'rejected').length, tone: 'bad' },
      ]} />
      {rows.some((s) => s.status === 'rejected') && (
        <Panel title="Rejected requests" className="mb-5">
          <ul className="space-y-2 text-[14px]">
            {rows.filter((s) => s.status === 'rejected').slice(0, 5).map((s) => (
              <li key={s.id}><Link className="wide font-[700] underline" to={`/shipments/${s.tracking_id}`}>{s.tracking_id}</Link> · {s.rejection_reason}</li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel pad={false} title="Recent shipments" actions={<Link className="text-[13px] underline" to="/shipments">See all</Link>}>
        {ships.loading && !ships.data ? <div className="p-4"><Skeleton /></div> : (
          <ShipmentTable rows={rows.slice(0, 10)} hubs={hubs.data ?? []} empty={
            <div className="p-4"><Empty title="No shipments yet" action={approved && <Link className="font-[650] underline" to="/seller/new">Create your first shipment</Link>}>
              {approved ? 'Create a shipment request and a coordinator will review it.' : 'Once your account is approved you can create shipment requests here.'}
            </Empty></div>
          } />
        )}
      </Panel>
    </div>
  )
}

/** Sheet sizes in square metres, for the weight estimate. Rolls have no fixed area. */
const SHEET_AREA: Record<string, number> = { A4: 0.06237, A3: 0.12474, A5: 0.031185, Letter: 0.06032, Legal: 0.07676, Tabloid: 0.12064 }

export function CreateShipment() {
  const seller = useMySeller()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const today = new Date().toISOString().slice(0, 10)
  const [f, setF] = useState({
    pickup_address: '', origin_city: '', origin_state: '', origin_pin_code: '',
    customer_name: '', customer_email: '', customer_phone: '',
    delivery_address: '', destination_city: '', destination_state: '', destination_pin_code: '',
    paper_type: 'Copier paper', paper_size: 'A4', gsm: '75', quantity: '', quantity_unit: 'reams',
    package_count: '', total_weight_kg: '', priority: 'standard', expected_delivery_date: '', handling_instructions: '',
  })
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }))

  useEffect(() => {
    const s = seller.data
    if (s) setF((p) => ({ ...p, pickup_address: p.pickup_address || s.pickup_address, origin_city: p.origin_city || s.pickup_city, origin_state: p.origin_state || s.pickup_state, origin_pin_code: p.origin_pin_code || s.pickup_pin_code }))
  }, [seller.data])

  // Only estimated when size, GSM and quantity are all known; rolls are never estimated.
  const estimate = useMemo(() => {
    const area = SHEET_AREA[f.paper_size]
    const gsm = Number(f.gsm)
    const qty = Number(f.quantity)
    if (!area || !gsm || !qty) return null
    const sheets = f.quantity_unit === 'reams' ? qty * 500 : qty
    return Math.round(((sheets * area * gsm) / 1000) * 10) / 10
  }, [f.paper_size, f.gsm, f.quantity, f.quantity_unit])

  if (seller.loading) return <Skeleton rows={6} />
  if (seller.data?.status !== 'approved')
    return (
      <div className="max-w-2xl">
        <PageHeader title="New shipment" />
        <VerificationBanner seller={seller.data} />
      </div>
    )

  const check = (): string | null => {
    const req: (keyof typeof f)[] = ['pickup_address', 'origin_city', 'origin_state', 'customer_name', 'customer_email', 'customer_phone', 'delivery_address', 'destination_city', 'destination_state', 'paper_type', 'paper_size', 'quantity', 'package_count', 'total_weight_kg', 'expected_delivery_date']
    const miss = req.find((k) => !String(f[k]).trim())
    if (miss) return `Fill in ${miss.replace(/_/g, ' ')}.`
    if (!PIN_RE.test(f.origin_pin_code) || !PIN_RE.test(f.destination_pin_code)) return 'PIN codes have 6 digits and do not start with 0.'
    if (!EMAIL_RE.test(f.customer_email.trim())) return "Enter the customer's email address."
    if (!PHONE_RE.test(f.customer_phone)) return "Enter the customer's 10-digit mobile number."
    if (!(Number(f.gsm) >= 30 && Number(f.gsm) <= 500)) return 'GSM must be between 30 and 500.'
    if (!(Number(f.quantity) > 0) || !Number.isInteger(Number(f.quantity))) return 'Quantity must be a whole number above 0.'
    if (!(Number(f.package_count) > 0) || !Number.isInteger(Number(f.package_count))) return 'Package count must be a whole number above 0.'
    if (!(Number(f.total_weight_kg) > 0)) return 'Total weight must be above 0 kg.'
    if (f.expected_delivery_date < today) return 'Expected delivery date cannot be in the past.'
    return null
  }

  return (
    <div className="max-w-4xl">
      <PageHeader title="New shipment request" sub="A coordinator reviews it. The tracking ID is created as soon as you submit; the printable label appears once it is approved." />
      <form className="flex flex-col gap-5" onSubmit={(e) => e.preventDefault()}>
        <Panel title="Pickup (from your business profile, change if needed)">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Pickup address" name="pickup_address" required className="sm:col-span-2" value={f.pickup_address} onChange={set('pickup_address')} />
            <TextField label="Origin city" name="origin_city" required value={f.origin_city} onChange={set('origin_city')} />
            <TextField label="Origin PIN code" name="origin_pin_code" required inputMode="numeric" value={f.origin_pin_code} onChange={set('origin_pin_code')} />
            <SelectField label="Origin state" className="sm:col-span-2" value={f.origin_state || null} onChange={set('origin_state')} options={STATE_OPTIONS} />
          </div>
        </Panel>
        <Panel title="Customer and delivery">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Customer name" name="customer_name" required value={f.customer_name} onChange={set('customer_name')} />
            <TextField label="Customer mobile" name="customer_phone" type="tel" required value={f.customer_phone} onChange={set('customer_phone')} />
            <TextField label="Customer email" name="customer_email" type="email" required className="sm:col-span-2" value={f.customer_email} onChange={set('customer_email')}
              hint="The customer sees this shipment after they sign up and verify this exact email. If they have no account yet, an invitation is queued." />
            <TextField label="Delivery address" name="delivery_address" required className="sm:col-span-2" value={f.delivery_address} onChange={set('delivery_address')} />
            <TextField label="Destination city" name="destination_city" required value={f.destination_city} onChange={set('destination_city')} />
            <TextField label="Destination PIN code" name="destination_pin_code" required inputMode="numeric" value={f.destination_pin_code} onChange={set('destination_pin_code')} />
            <SelectField label="Destination state" className="sm:col-span-2" value={f.destination_state || null} onChange={set('destination_state')} options={STATE_OPTIONS} />
          </div>
        </Panel>
        <Panel title="Paper">
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField label="Paper type" value={f.paper_type} onChange={set('paper_type')} options={PAPER_TYPES.map((p) => ({ value: p, label: p }))} />
            <SelectField label="Paper size" value={f.paper_size} onChange={set('paper_size')} options={PAPER_SIZES.map((p) => ({ value: p, label: p }))} />
            <TextField label="GSM" name="gsm" required inputMode="numeric" value={f.gsm} onChange={(v) => set('gsm')(v.replace(/\D/g, ''))} />
            <TextField label="Quantity" name="quantity" required inputMode="numeric" value={f.quantity} onChange={(v) => set('quantity')(v.replace(/\D/g, ''))} />
            <SelectField label="Counted in" value={f.quantity_unit} onChange={set('quantity_unit')} options={[{ value: 'reams', label: 'Reams (500 sheets)' }, { value: 'sheets', label: 'Sheets' }]} />
            <TextField label="Package count" name="package_count" required inputMode="numeric" value={f.package_count} onChange={(v) => set('package_count')(v.replace(/\D/g, ''))} />
            <div className="flex flex-col gap-2 sm:col-span-3 sm:flex-row sm:items-end">
              <TextField label="Total weight (kg)" name="total_weight_kg" required inputMode="decimal" className="sm:max-w-64" value={f.total_weight_kg} onChange={(v) => set('total_weight_kg')(v.replace(/[^\d.]/g, ''))} />
              {estimate !== null ? (
                <div className="flex items-center gap-3 pb-1 text-[13.5px] text-ink-2">
                  <span>Paper alone weighs about <strong>{estimate} kg</strong> ({f.paper_size}, {f.gsm} GSM). Packaging is extra.</span>
                  <GlassButton size="sm" type="button" onClick={() => set('total_weight_kg')(String(estimate))}>Use estimate</GlassButton>
                </div>
              ) : (
                <span className="pb-3 text-[13px] text-ink-3">An estimate appears once size, GSM and quantity are known (not for rolls).</span>
              )}
            </div>
          </div>
        </Panel>
        <Panel title="Timing and handling">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Priority" value={f.priority} onChange={set('priority')} options={[{ value: 'standard', label: 'Standard' }, { value: 'express', label: 'Express' }, { value: 'urgent', label: 'Urgent' }]} />
            <div className="flex flex-col gap-2">
              <span className="px-1 text-[13px] font-[600] text-ink-2">Expected delivery date<span className="text-signal"> *</span></span>
              <GlassDateReel aria-label="Expected delivery date" mode="date" min={today} onValueChange={(v) => set('expected_delivery_date')((v ?? '').slice(0, 10))} />
              <span className="px-1 text-[12px] text-ink-3">{f.expected_delivery_date ? `Selected: ${new Date(f.expected_delivery_date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}` : 'Spin to choose a date.'}</span>
            </div>
            <div className="sm:col-span-2"><TextArea label="Special handling instructions" value={f.handling_instructions} onChange={set('handling_instructions')} placeholder="e.g. Keep dry; stack no more than 6 cartons high" /></div>
          </div>
        </Panel>
        {error && <Notice tone="bad">{error}</Notice>}
        <GlassActionButton size="lg" material="tinted" className="self-start bg-midnight text-white dark:bg-cyan dark:text-midnight" pendingLabel="Submitting" successLabel="Submitted" errorLabel="Fix and submit again"
          onAction={async () => {
            const p = check()
            setError(p)
            if (p) throw new Error(p)
            try {
              const s = await api.createShipment({ ...f, customer_email: f.customer_email.trim().toLowerCase() })
              setTimeout(() => navigate(`/shipments/${s.tracking_id}`), 600)
            } catch (e) {
              setError(errorText(e))
              throw e
            }
          }}>
          Submit shipment request
        </GlassActionButton>
      </form>
    </div>
  )
}

const DOC_TYPES = [
  { value: 'registration_certificate', label: 'Registration certificate' },
  { value: 'gst_certificate', label: 'GST certificate' },
  { value: 'address_proof', label: 'Address proof' },
  { value: 'other', label: 'Other' },
]

export function SellerProfile() {
  const { session } = useAuth()
  const seller = useMySeller()
  const docs = useLiveQuery<SellerDocument[]>(async () => (await supabase.from('seller_documents').select('*').order('uploaded_at', { ascending: false })).data ?? [], ['sellers'], [])
  const s = seller.data
  const editable = !s || s.status === 'pending' || s.status === 'rejected'
  const [f, setF] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [docType, setDocType] = useState('registration_certificate')
  const [file, setFile] = useState<File | null>(null)
  useEffect(() => {
    if (s) setF({
      business_name: s.business_name, representative_name: s.representative_name, phone: s.phone, address: s.address, city: s.city, state: s.state,
      pin_code: s.pin_code, registration_number: s.registration_number ?? '', gstin: s.gstin ?? '', pickup_address: s.pickup_address,
      pickup_city: s.pickup_city, pickup_state: s.pickup_state, pickup_pin_code: s.pickup_pin_code,
    })
  }, [s])
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }))

  if (seller.loading) return <Skeleton rows={6} />
  return (
    <div className="max-w-4xl">
      <PageHeader title="Business profile" sub="Verified details appear to coordinators, hubs and your customers." actions={s && <Pill tone={VERIFICATION_TONE[s.status]}>{VERIFICATION_LABEL[s.status]}</Pill>} />
      <div className="flex flex-col gap-5">
        <VerificationBanner seller={s} />
        {s && !editable && (
          <Panel title="Verified details">
            <DL items={[
              ['Business', s.business_name], ['Representative', s.representative_name], ['Phone', s.phone], ['Email', s.email],
              ['Address', `${s.address}, ${s.city}, ${s.state} ${s.pin_code}`], ['Registration no.', s.registration_number], ['GSTIN', s.gstin],
              ['Pickup location', `${s.pickup_address}, ${s.pickup_city}, ${s.pickup_state} ${s.pickup_pin_code}`],
              ['Reviewed', s.reviewed_at ? fmtDateTime(s.reviewed_at) : '—'],
            ]} />
          </Panel>
        )}
        {editable && (
          <Panel title={s ? 'Update and resubmit your application' : 'Seller application'}>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
              <TextField label="Business name" name="business_name" required value={f.business_name ?? ''} onChange={set('business_name')} />
              <TextField label="Authorised representative" name="representative_name" required value={f.representative_name ?? ''} onChange={set('representative_name')} />
              <TextField label="Mobile" name="phone" required value={f.phone ?? ''} onChange={set('phone')} />
              <TextField label="GSTIN" name="gstin" value={f.gstin ?? ''} onChange={(v) => set('gstin')(v.toUpperCase())} />
              <TextField label="Registration number" name="registration_number" value={f.registration_number ?? ''} onChange={set('registration_number')} />
              <TextField label="Business address" name="address" required value={f.address ?? ''} onChange={set('address')} />
              <TextField label="City" name="city" required value={f.city ?? ''} onChange={set('city')} />
              <TextField label="PIN code" name="pin_code" required value={f.pin_code ?? ''} onChange={set('pin_code')} />
              <SelectField label="State" value={f.state || null} onChange={set('state')} options={STATE_OPTIONS} />
              <TextField label="Pickup address" name="pickup_address" required value={f.pickup_address ?? ''} onChange={set('pickup_address')} />
              <TextField label="Pickup city" name="pickup_city" required value={f.pickup_city ?? ''} onChange={set('pickup_city')} />
              <TextField label="Pickup PIN code" name="pickup_pin_code" required value={f.pickup_pin_code ?? ''} onChange={set('pickup_pin_code')} />
              <SelectField label="Pickup state" value={f.pickup_state || null} onChange={set('pickup_state')} options={STATE_OPTIONS} />
              {error && <div className="sm:col-span-2"><Notice tone="bad">{error}</Notice></div>}
              <div className="sm:col-span-2">
                <GlassActionButton material="tinted" className="bg-midnight text-white dark:bg-cyan dark:text-midnight" pendingLabel="Submitting" successLabel="Submitted for review"
                  onAction={async () => {
                    setError(null)
                    if (!PIN_RE.test(f.pin_code ?? '') || !PIN_RE.test(f.pickup_pin_code ?? '')) { setError('PIN codes have 6 digits.'); throw new Error('pin') }
                    if (f.gstin && !GSTIN_RE.test(f.gstin)) { setError('That GSTIN is not in the 15-character format.'); throw new Error('gstin') }
                    if (!PHONE_RE.test(f.phone ?? '')) { setError('Enter a 10-digit mobile number.'); throw new Error('phone') }
                    try { await api.submitSellerApplication(f); await seller.reload() } catch (e) { setError(errorText(e)); throw e }
                  }}>
                  Submit for verification
                </GlassActionButton>
              </div>
            </form>
          </Panel>
        )}
        {s && (
          <Panel title="Supporting documents" actions={<span className="text-[12.5px] text-ink-3">Private: only you and administrators can open them</span>}>
            <div className="flex flex-col gap-4">
              {(docs.data ?? []).length ? (
                <ul className="divide-y divide-line text-[14px]">
                  {(docs.data ?? []).map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                      <span>{DOC_TYPES.find((t) => t.value === d.doc_type)?.label ?? d.doc_type} · {d.file_name}</span>
                      <button className="underline" onClick={async () => window.open(await api.signedUrl('seller-documents', d.storage_path), '_blank', 'noopener')}>Open</button>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[14px] text-ink-3">No documents uploaded yet.</p>}
              <div className="grid gap-3 sm:grid-cols-[220px_1fr_auto] sm:items-end">
                <SelectField label="Document type" value={docType} onChange={setDocType} options={DOC_TYPES} />
                <label className="flex flex-col gap-1.5">
                  <span className="px-1 text-[13px] font-[600] text-ink-2">File (PDF or image, up to 5 MB)</span>
                  <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="qt-field" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                </label>
                <GlassActionButton disabled={!file} icon={<HugeiconsIcon icon={Upload04Icon} />} pendingLabel="Uploading" successLabel="Uploaded" resetAfter={1500}
                  onAction={async () => {
                    if (!file || !session) return
                    if (file.size > 5 * 1024 * 1024) { setError('That file is larger than 5 MB.'); throw new Error('size') }
                    const path = `${session.user.id}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`
                    try {
                      await api.upload('seller-documents', path, file)
                      await api.registerSellerDocument(path, file.name, docType)
                      setFile(null)
                      await docs.reload()
                    } catch (e) { setError(errorText(e)); throw e }
                  }}>
                  Upload
                </GlassActionButton>
              </div>
            </div>
          </Panel>
        )}
      </div>
    </div>
  )
}
