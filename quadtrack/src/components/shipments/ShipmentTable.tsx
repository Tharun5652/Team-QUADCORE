import { Link, useNavigate } from 'react-router'
import { fmtDate, fmtAgo } from '@/lib/format'
import { isOverdue } from '@/lib/status'
import type { Hub, Shipment } from '@/types/app'
import { Pill, StatusPill, Table } from '@/components/ui'
import { JourneyRail } from './JourneyRail'

export function ShipmentTable({ rows, hubs, empty, showCustomer = true, showSeller = false }: { rows: Shipment[]; hubs?: Hub[]; empty?: React.ReactNode; showCustomer?: boolean; showSeller?: boolean }) {
  const navigate = useNavigate()
  if (!rows.length) return <>{empty}</>
  return (
    <Table head={['Tracking ID', 'Route', 'Journey', 'Status', showCustomer ? 'Customer' : null, showSeller ? 'Paper' : null, 'Expected', 'Updated'].filter((h) => h !== null)}>
      {rows.map((s) => (
        <tr key={s.id} className="cursor-pointer hover:bg-panel-2" onClick={() => navigate(`/shipments/${s.tracking_id}`)}>
          <td>
            <Link to={`/shipments/${s.tracking_id}`} className="wide font-[700] whitespace-nowrap hover:underline" onClick={(e) => e.stopPropagation()}>
              {s.tracking_id}
            </Link>
            {s.is_demo && <div className="text-[11.5px] text-ink-3">Demo record</div>}
          </td>
          <td className="whitespace-nowrap">
            {s.origin_city} <span className="text-ink-3">to</span> {s.destination_city}
          </td>
          <td className="w-40 min-w-32"><JourneyRail shipment={s} hubs={hubs} compact /></td>
          <td>
            <div className="flex flex-wrap gap-1">
              <StatusPill status={s.status} delayed={s.is_delayed} />
              {(s.has_open_issue || s.integrity_flag) && <Pill tone="bad">Issue</Pill>}
            </div>
          </td>
          {showCustomer && <td className="max-w-40 truncate">{s.customer_name}</td>}
          {showSeller && <td className="whitespace-nowrap">{s.paper_type} · {s.quantity} {s.quantity_unit}</td>}
          <td className={isOverdue(s) ? 'font-[650] whitespace-nowrap text-signal' : 'whitespace-nowrap'}>{fmtDate(s.expected_delivery_date)}</td>
          <td className="whitespace-nowrap text-ink-3">{fmtAgo(s.updated_at)}</td>
        </tr>
      ))}
    </Table>
  )
}
