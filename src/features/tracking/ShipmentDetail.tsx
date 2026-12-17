import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import { Download01Icon, MoreHorizontalIcon, PrinterIcon, QrCodeIcon, Copy01Icon } from '@hugeicons/core-free-icons'
import { GlassTabs } from '@/components/liquid-glass'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuSeparator, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { GlassAccordion, GlassAccordionContent, GlassAccordionItem, GlassAccordionTrigger } from '@/components/liquid-glass/glass-accordion'
import { toast } from '@/components/liquid-glass/glass-toast'
import { supabase } from '@/lib/supabase'
import { useLiveQuery } from '@/hooks/useRealtime'
import { useHubs } from '@/hooks/useData'
import { useAuth } from '@/hooks/useAuth'
import { api } from '@/services/api'
import { downloadLabel, downloadQrPng, printLabel, qrDataUrl, trackingUrl } from '@/lib/label'
import { errorText, fmtAgo, fmtDate, fmtDateTime } from '@/lib/format'
import { isOverdue, LEG_LABEL, ROUTE_LABEL } from '@/lib/status'
import { DL, Empty, Notice, Panel, Pill, Skeleton, StatusPill } from '@/components/ui'
import { JourneyRail } from '@/components/shipments/JourneyRail'
import { Passport, Timeline } from '@/components/shipments/Timeline'
import type { CustodyHandover, DeliveryProof, Participants, RouteLeg, Shipment, TrackingEvent } from '@/types/app'
import { ActionPanel } from './ActionPanel'

type Detail = { shipment: Shipment; events: TrackingEvent[]; custody: CustodyHandover[]; legs: RouteLeg[]; proofs: DeliveryProof[]; participants: Participants | null }

const LABEL_READY = (s: Shipment) => !['pending_approval', 'rejected', 'cancelled'].includes(s.status)
const SOURCE: Record<string, string> = { manual: 'reported by hand', browser_geolocation: "shared from partner's device", hub_scan: 'recorded by hub scan' }

export function ShipmentDetail() {
  const { trackingId = '' } = useParams()
  const { role } = useAuth()
  const hubs = useHubs()
  const [tab, setTab] = useState<'timeline' | 'passport' | 'details'>('timeline')
  const [qr, setQr] = useState<string | null>(null)

  const detail = useLiveQuery<Detail | null>(
    async () => {
      const shipment = await api.findShipment(trackingId)
      if (!shipment) return null
      const [ev, cu, lg, pr, participants] = await Promise.all([
        supabase.from('tracking_events').select('*').eq('shipment_id', shipment.id).order('created_at'),
        supabase.from('custody_handovers').select('*').eq('shipment_id', shipment.id).order('created_at'),
        supabase.from('shipment_route_legs').select('*').eq('shipment_id', shipment.id).order('seq'),
        supabase.from('delivery_proofs').select('*').eq('shipment_id', shipment.id),
        api.participants(shipment.id),
      ])
      return { shipment, events: ev.data ?? [], custody: cu.data ?? [], legs: lg.data ?? [], proofs: pr.data ?? [], participants }
    },
    ['shipments', 'tracking_events', 'custody_handovers', 'shipment_route_legs'],
    [trackingId],
  )

  const s = detail.data?.shipment
  useEffect(() => {
    if (s && LABEL_READY(s)) qrDataUrl(s.tracking_id, 360).then(setQr)
    else setQr(null)
  }, [s?.tracking_id, s?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  if (detail.loading && !detail.data) return <Skeleton rows={6} />
  if (detail.error) return <Notice tone="bad" title="Could not load the shipment">{errorText(detail.error)}</Notice>
  if (!s || !detail.data)
    return (
      <Empty title={`No shipment ${trackingId} for your account`} action={<Link className="underline" to="/scan">Scan or type another ID</Link>}>
        Either the tracking ID is wrong, or the shipment is not linked to you. Customers see shipments once the email the seller entered is verified on their account.
      </Empty>
    )

  const { events, custody, legs, proofs, participants } = detail.data
  const hubName = (id: string | null) => hubs.data?.find((h) => h.id === id)?.name
  const labelHubs = { origin: hubName(s.origin_hub_id), destination: hubName(s.destination_hub_id) }
  const overdue = isOverdue(s)
  const openProof = async (path: string) => {
    try {
      window.open(await api.signedUrl('delivery-proofs', path), '_blank', 'noopener')
    } catch (e) {
      toast.error('Could not open the proof', { description: errorText(e) })
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[13px] text-ink-3">
            <Link to="/shipments" className="underline">Shipments</Link> / {s.is_demo ? 'Demonstration record' : 'Shipment'}
          </div>
          <h1 className="wide mt-1 text-[30px] leading-none font-[760] tracking-tight">{s.tracking_id}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StatusPill status={s.status} delayed={s.is_delayed} />
            {overdue && <Pill tone="bad">Overdue</Pill>}
            {s.has_open_issue && <Pill tone="bad">Open issue</Pill>}
            {s.integrity_flag && <Pill tone="bad">Integrity warning</Pill>}
            <Pill>{s.priority === 'standard' ? 'Standard' : s.priority === 'express' ? 'Express' : 'Urgent'}</Pill>
            <span className="text-[12.5px] text-ink-3">Updated {fmtAgo(s.updated_at)}</span>
          </div>
        </div>
        <GlassDropdownMenu>
          <GlassDropdownMenuTrigger className="h-10 gap-2 px-4 text-[14px]" aria-label="Shipment actions">
            <HugeiconsIcon icon={MoreHorizontalIcon} /> Label & sharing
          </GlassDropdownMenuTrigger>
          <GlassDropdownMenuContent>
            <GlassDropdownMenuItem disabled={!LABEL_READY(s)} onSelect={() => downloadLabel(s, labelHubs)}>
              <HugeiconsIcon icon={Download01Icon} /> Download PDF label
            </GlassDropdownMenuItem>
            <GlassDropdownMenuItem disabled={!LABEL_READY(s)} onSelect={() => printLabel(s, labelHubs)}>
              <HugeiconsIcon icon={PrinterIcon} /> Print label
            </GlassDropdownMenuItem>
            <GlassDropdownMenuItem disabled={!LABEL_READY(s)} onSelect={() => downloadQrPng(s.tracking_id)}>
              <HugeiconsIcon icon={QrCodeIcon} /> Download QR image
            </GlassDropdownMenuItem>
            <GlassDropdownMenuSeparator />
            <GlassDropdownMenuItem onSelect={() => navigator.clipboard.writeText(trackingUrl(s.tracking_id)).then(() => toast.success('Tracking link copied'))}>
              <HugeiconsIcon icon={Copy01Icon} /> Copy tracking link
            </GlassDropdownMenuItem>
          </GlassDropdownMenuContent>
        </GlassDropdownMenu>
      </div>

      {s.status === 'rejected' && <Notice tone="bad" title="Request rejected">{s.rejection_reason}</Notice>}
      {s.is_delayed && <Notice tone="warn" title="Delayed">{s.delay_reason}</Notice>}

      {/* rail + where now */}
      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[14px] font-[650]">Journey · {s.route_type ? ROUTE_LABEL[s.route_type] : 'route not planned'}</h2>
          <span className="text-[13px] text-ink-3">Expected by {fmtDate(s.expected_delivery_date)}</span>
        </div>
        <JourneyRail shipment={s} hubs={hubs.data ?? []} />
        <div className="mt-4 grid gap-3 border-t border-line pt-4 text-[13.5px] sm:grid-cols-3">
          <div>
            <div className="text-ink-3">With</div>
            <div className="font-[600]">{s.current_custodian_label ?? '—'}</div>
          </div>
          <div>
            <div className="text-ink-3">Last reported location</div>
            <div className="font-[600]">{s.last_location_label ?? 'None reported yet'}</div>
            {s.last_location_at && <div className="text-[12px] text-ink-3">{fmtDateTime(s.last_location_at)}, {SOURCE[s.last_location_source ?? ''] ?? ''}</div>}
          </div>
          <div>
            <div className="text-ink-3">Pickup</div>
            <div className="font-[600]">{s.pickup_scheduled_at ? fmtDateTime(s.pickup_scheduled_at) : 'Not scheduled'}</div>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <ActionPanel shipment={s} legs={legs} participants={participants} />

          <section className="rounded-2xl border border-line bg-panel">
            <div className="border-b border-line p-3">
              <GlassTabs aria-label="Shipment record" value={tab} onValueChange={setTab}
                options={[{ value: 'timeline', label: 'Timeline' }, { value: 'passport', label: 'Shipment Passport' }, { value: 'details', label: 'Details' }]} />
            </div>
            <div className="p-4">
              {tab === 'timeline' && <Timeline events={events} />}
              {tab === 'passport' && (
                <>
                  <p className="mb-3 text-[13px] text-ink-3">Every change of custody, with who handed over, who received, where, the count and the condition. Red rows failed the integrity check.</p>
                  <Passport handovers={custody} onProof={openProof} />
                </>
              )}
              {tab === 'details' && (
                // A coloured band behind the tiles gives the accordion's glass something to bend.
                <div className="rounded-2xl bg-glacier/70 p-4 dark:bg-harbor/50">
                  <GlassAccordion variant="tiles" defaultValue={['paper']}>
                    <GlassAccordionItem value="paper">
                      <GlassAccordionTrigger>Paper and packages</GlassAccordionTrigger>
                      <GlassAccordionContent>
                        <DL items={[
                          ['Paper', `${s.paper_type}, ${s.paper_size}, ${s.gsm} GSM`],
                          ['Quantity', `${s.quantity} ${s.quantity_unit}`],
                          ['Packages', s.package_count],
                          ['Total weight', `${s.total_weight_kg} kg`],
                          ['Handling', s.handling_instructions ?? 'None'],
                        ]} />
                      </GlassAccordionContent>
                    </GlassAccordionItem>
                    <GlassAccordionItem value="addresses">
                      <GlassAccordionTrigger>Pickup and delivery</GlassAccordionTrigger>
                      <GlassAccordionContent>
                        <DL items={[
                          ['Pickup', `${s.pickup_address}, ${s.origin_city}, ${s.origin_state} ${s.origin_pin_code}`],
                          ['Deliver to', `${s.customer_name}, ${s.delivery_address}, ${s.destination_city}, ${s.destination_state} ${s.destination_pin_code}`],
                          ['Customer contact', role === 'hub_operator' ? 'Hidden for hub staff' : `${s.customer_phone} · ${s.customer_email}`],
                          ['Customer account', s.customer_id ? 'Linked and verified' : 'Not linked yet (invitation pending)'],
                        ]} />
                      </GlassAccordionContent>
                    </GlassAccordionItem>
                    <GlassAccordionItem value="legs">
                      <GlassAccordionTrigger>Route legs and partners</GlassAccordionTrigger>
                      <GlassAccordionContent>
                        {participants?.legs.length ? (
                          <ul className="space-y-2 text-[13.5px]">
                            {participants.legs.map((l) => (
                              <li key={l.id}>
                                <strong>{l.seq}. {LEG_LABEL[l.leg_type]}</strong>{' '}
                                {l.from_hub && <>from {l.from_hub} </>}{l.to_hub && <>to {l.to_hub} </>}· {l.partner_name ?? 'partner not assigned'} · {l.status.replace('_', ' ')}
                              </li>
                            ))}
                          </ul>
                        ) : 'The coordinator plans the route after approval.'}
                      </GlassAccordionContent>
                    </GlassAccordionItem>
                  </GlassAccordion>
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-5">
          <Panel title="Shipping label">
            {qr ? (
              <div className="flex flex-col items-center gap-2">
                <img src={qr} alt={`QR code for ${s.tracking_id}`} className="w-44 rounded-lg bg-white p-2" />
                <div className="wide text-[13px] font-[700]">{s.tracking_id}</div>
                <p className="text-center text-[12px] text-ink-3">The code holds only the tracking link. Opening it still needs an authorised sign-in.</p>
              </div>
            ) : (
              <p className="text-[13.5px] text-ink-3">The QR label becomes available once a coordinator approves the request.</p>
            )}
          </Panel>
          <Panel title="Sender">
            <DL items={[
              ['Business', participants?.seller?.business_name ?? '—'],
              ['Location', participants?.seller ? `${participants.seller.city}, ${participants.seller.state}` : '—'],
              ['Contact', participants?.seller?.phone ?? '—'],
            ]} />
          </Panel>
          {proofs.length > 0 && (
            <Panel title="Proof of delivery">
              {proofs.map((p) => (
                <div key={p.id} className="text-[13.5px]">
                  Received by <strong>{p.receiver_name}</strong> on {fmtDateTime(p.created_at)}
                  {p.notes && <div className="text-ink-3">{p.notes}</div>}
                  {p.storage_path && <button className="mt-1 underline" onClick={() => openProof(p.storage_path!)}>Open photo</button>}
                </div>
              ))}
            </Panel>
          )}
        </aside>
      </div>
    </div>
  )
}
