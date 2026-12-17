import { useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { PlayIcon, PauseIcon } from '@hugeicons/core-free-icons'
import { GlassButton } from '@/components/liquid-glass'
import { fmtDateTime } from '@/lib/format'
import { ROLE_LABEL, STATUS_LABEL } from '@/lib/status'
import type { CustodyHandover, TrackingEvent } from '@/types/app'
import { cx, Pill } from '@/components/ui'
import { useEffect } from 'react'

const EVENT_TONE: Record<string, string> = {
  status_change: 'bg-midnight dark:bg-glacier',
  created: 'bg-midnight dark:bg-glacier',
  delay_reported: 'bg-amber',
  integrity_warning: 'bg-signal',
  issue_reported: 'bg-signal',
  issue_resolved: 'bg-emerald',
  delay_cleared: 'bg-emerald',
  location_reported: 'bg-cyan',
  transit_update: 'bg-cyan',
  correction: 'bg-ink-3',
}

const SOURCE_LABEL: Record<string, string> = {
  manual: 'Reported by hand',
  browser_geolocation: "Shared from partner's device",
  hub_scan: 'Hub scan',
}

/** Chronological tracking timeline with a journey replay (steps through the recorded events). */
export function Timeline({ events }: { events: TrackingEvent[] }) {
  const [replay, setReplay] = useState<number | null>(null)
  const sorted = [...events].sort((a, b) => a.created_at.localeCompare(b.created_at))

  useEffect(() => {
    if (replay === null) return
    if (replay >= sorted.length - 1) {
      const t = setTimeout(() => setReplay(null), 1600)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setReplay((r) => (r === null ? null : r + 1)), 900)
    return () => clearTimeout(t)
  }, [replay, sorted.length])

  const shown = replay === null ? sorted : sorted.slice(0, replay + 1)

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[13px] text-ink-3">{sorted.length} recorded events. Nothing here can be edited; corrections are added as new events.</p>
        {sorted.length > 1 && (
          <GlassButton size="sm" icon={<HugeiconsIcon icon={replay === null ? PlayIcon : PauseIcon} />} iconPosition="start"
            onClick={() => setReplay((r) => (r === null ? 0 : null))}>
            {replay === null ? 'Replay journey' : 'Stop replay'}
          </GlassButton>
        )}
      </div>
      <ol className="relative ml-2 border-l-2 border-line" aria-live={replay === null ? undefined : 'polite'}>
        {shown.map((e, i) => (
          <li key={e.id} className={cx('relative pb-4 pl-5', replay !== null && i === shown.length - 1 && 'motion-safe:animate-[fadeIn_.35s_ease]')}>
            <span className={cx('absolute top-1.5 -left-[7px] size-3 rounded-full ring-4 ring-panel', EVENT_TONE[e.event_type] ?? 'bg-ink-3')} />
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-[14px] font-[600]">{e.message}</span>
              {e.status_to && e.event_type !== 'created' && <Pill tone="neutral">{STATUS_LABEL[e.status_to]}</Pill>}
            </div>
            <div className="mt-0.5 text-[12.5px] text-ink-3">
              {fmtDateTime(e.created_at)}
              {e.actor_role && <> · {ROLE_LABEL[e.actor_role]}</>}
              {e.location_label && <> · {e.location_label}</>}
              {e.location_source && <> ({SOURCE_LABEL[e.location_source] ?? e.location_source})</>}
              {e.lat != null && e.lng != null && (
                <>
                  {' '}
                  <a className="underline" href={`https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lng}#map=13/${e.lat}/${e.lng}`} target="_blank" rel="noreferrer">
                    view reported point
                  </a>
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

const COND: Record<string, string> = { good: 'Good', damaged: 'Damaged', missing_items: 'Missing items' }

/** QUADTRACK Shipment Passport: the chain of custody, one row per handover. */
export function Passport({ handovers, onProof }: { handovers: CustodyHandover[]; onProof?: (path: string) => void }) {
  if (!handovers.length) return <p className="text-[14px] text-ink-3">No handovers yet. The first one is recorded when the pickup partner collects the shipment.</p>
  return (
    <ol className="space-y-3">
      {handovers.map((h, i) => (
        <li key={h.id} className={cx('rounded-xl border px-4 py-3', h.integrity_ok ? 'border-line' : 'border-signal/50 bg-signal/[0.04]')}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="wide text-[12px] font-[700] text-ink-3">#{i + 1}</span>
            <span className="text-[14px] font-[650]">
              {h.from_label} <span className="text-ink-3">to</span> {h.to_label}
            </span>
            <Pill tone={h.integrity_ok ? 'good' : 'bad'}>{h.integrity_ok ? 'Verified' : 'Check failed'}</Pill>
          </div>
          <div className="mt-1.5 grid gap-x-6 gap-y-1 text-[13px] text-ink-2 sm:grid-cols-2 lg:grid-cols-4">
            <span>{h.place_label}</span>
            <span>{fmtDateTime(h.created_at)}</span>
            <span className={h.package_count !== h.expected_package_count ? 'font-[650] text-signal' : ''}>
              {h.package_count} of {h.expected_package_count} packages
            </span>
            <span className={h.condition !== 'good' ? 'font-[650] text-signal' : ''}>Condition: {COND[h.condition]}</span>
          </div>
          <div className="mt-1 text-[12.5px] text-ink-3">
            Status at handover: {STATUS_LABEL[h.status_at_handover]}
            {h.notes && <> · Note: {h.notes}</>}
            {h.proof_path && onProof && (
              <>
                {' · '}
                <button className="underline" onClick={() => onProof(h.proof_path!)}>
                  View delivery proof
                </button>
              </>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
