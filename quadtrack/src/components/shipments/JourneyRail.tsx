import { journeyPosition, journeyStations } from '@/lib/status'
import type { Hub, Shipment } from '@/types/app'
import { cx } from '@/components/ui'

/**
 * The journey rail: the shipment's own route drawn as a transit line. Stations are the real
 * stops of this route (no interstate stops on a local delivery). The cyan pulse sits where the
 * last recorded event put the shipment; it is a schematic, not a map position.
 */
export function JourneyRail({ shipment, hubs, compact = false }: { shipment: Shipment; hubs?: Hub[]; compact?: boolean }) {
  const hubName = (id: string | null) => hubs?.find((h) => h.id === id)?.city
  const stations = journeyStations(shipment, { origin: hubName(shipment.origin_hub_id), destination: hubName(shipment.destination_hub_id) })
  const pos = journeyPosition(shipment)
  const segments = stations.length - 1
  const stopped = pos < 0
  const done = shipment.status === 'delivered'
  const pct = stopped ? 0 : Math.min(100, (pos / segments) * 100)
  const planned = !!shipment.route_type

  return (
    <div className={cx('relative w-full', compact ? 'pt-1 pb-0.5' : 'pt-2 pb-1')} role="img"
      aria-label={`Route: ${stations.map((s) => s.label).join(', ')}. ${stopped ? 'Journey stopped.' : done ? 'Delivered.' : 'In progress.'}`}>
      <div className={cx('relative', compact ? 'mx-1.5 h-4' : 'mx-3 h-6')}>
        {/* the line still to travel */}
        <div className={cx('absolute top-1/2 right-0 left-0 -translate-y-1/2 rounded-full', compact ? 'h-[3px]' : 'h-1',
          planned ? 'bg-line-strong' : 'bg-[repeating-linear-gradient(90deg,var(--line-strong)_0_6px,transparent_6px_11px)]')} />
        {/* the line travelled */}
        <div
          className={cx('absolute top-1/2 left-0 -translate-y-1/2 rounded-full transition-[width] duration-700 ease-[var(--ease-out)]', compact ? 'h-[3px]' : 'h-1',
            done ? 'bg-emerald' : 'bg-midnight dark:bg-glacier')}
          style={{ width: `${pct}%` }}
        />
        {stations.map((st, i) => {
          const left = (i / segments) * 100
          const reached = !stopped && pos >= i
          const here = !stopped && !done && pos === i
          return (
            <span key={st.key} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${left}%` }}>
              <span className={cx('block rounded-full border-2', compact ? 'size-2.5' : 'size-3.5',
                reached ? (done ? 'border-emerald bg-emerald' : 'border-midnight bg-panel dark:border-glacier') : 'border-line-strong bg-panel',
                here && '!border-cyan !bg-cyan qt-live')} />
            </span>
          )
        })}
        {/* between two stations: the moving marker */}
        {!stopped && !done && pos % 1 !== 0 && (
          <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-700 ease-[var(--ease-out)]" style={{ left: `${pct}%` }}>
            <span className={cx('qt-live block rounded-full bg-cyan ring-2 ring-panel', compact ? 'size-2.5' : 'size-3.5')} />
          </span>
        )}
      </div>
      {!compact && (
        <div className="relative mt-2 h-9">
          {stations.map((st, i) => {
            const left = (i / segments) * 100
            const align = i === 0 ? 'translate-x-0 text-left' : i === segments ? '-translate-x-full text-right' : '-translate-x-1/2 text-center'
            return (
              <div key={st.key} className={cx('absolute top-0 w-[4.5rem] text-[11px] leading-tight sm:w-28 sm:text-[12px]', align)} style={{ left: `${left}%` }}>
                <div className="font-[600]">{st.label}</div>
                <div className="truncate text-ink-3">{st.sub ?? '—'}</div>
              </div>
            )
          })}
        </div>
      )}
      {!planned && !compact && !stopped && <p className="mt-1 text-[12px] text-ink-3">Route not planned yet. The coordinator chooses hubs after approval.</p>}
    </div>
  )
}
