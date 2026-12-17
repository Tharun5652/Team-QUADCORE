import { useMemo, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { FileExportIcon, PrinterIcon } from '@hugeicons/core-free-icons'
import { GlassButtonGroup, GlassButtonGroupItem, GlassTabs } from '@/components/liquid-glass'
import { useHubs, useShipments } from '@/hooks/useData'
import { useAuth } from '@/hooks/useAuth'
import { downloadCsv, errorText } from '@/lib/format'
import { ACTIVE_STATUSES, isOverdue, STATUS_LABEL } from '@/lib/status'
import { Empty, Notice, PageHeader, Panel, SelectField, Skeleton } from '@/components/ui'
import { ShipmentTable } from '@/components/shipments/ShipmentTable'
import type { Shipment } from '@/types/app'

type Group = 'all' | 'pending' | 'active' | 'delivered' | 'exceptions' | 'closed'
type Sort = 'newest' | 'oldest' | 'due'

export const GROUP_FILTER: Record<Group, (s: Shipment) => boolean> = {
  all: () => true,
  pending: (s) => s.status === 'pending_approval',
  active: (s) => ACTIVE_STATUSES.includes(s.status),
  delivered: (s) => s.status === 'delivered',
  exceptions: (s) => s.is_delayed || s.has_open_issue || s.integrity_flag || isOverdue(s),
  closed: (s) => s.status === 'rejected' || s.status === 'cancelled',
}

export function ShipmentsPage() {
  const { role } = useAuth()
  const ships = useShipments()
  const hubs = useHubs()
  const [group, setGroup] = useState<Group>('all')
  const [text, setText] = useState('')
  const [hub, setHub] = useState('any')
  const [sort, setSort] = useState<Sort>('newest')

  const rows = useMemo(() => {
    const q = text.trim().toLowerCase()
    const list = (ships.data ?? [])
      .filter(GROUP_FILTER[group])
      .filter((s) => hub === 'any' || s.origin_hub_id === hub || s.destination_hub_id === hub)
      .filter((s) => !q || [s.tracking_id, s.customer_name, s.origin_city, s.destination_city, s.paper_type, STATUS_LABEL[s.status]].join(' ').toLowerCase().includes(q))
    return list.sort((a, b) =>
      sort === 'newest' ? b.created_at.localeCompare(a.created_at) : sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : a.expected_delivery_date.localeCompare(b.expected_delivery_date),
    )
  }, [ships.data, group, text, hub, sort])

  const exportCsv = () =>
    downloadCsv(`quadtrack-shipments-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((s) => ({
      tracking_id: s.tracking_id, status: STATUS_LABEL[s.status], delayed: s.is_delayed, route: s.route_type ?? '',
      origin: `${s.origin_city}, ${s.origin_state}`, destination: `${s.destination_city}, ${s.destination_state}`,
      customer: s.customer_name, paper: `${s.paper_type} ${s.paper_size} ${s.gsm}gsm`, quantity: `${s.quantity} ${s.quantity_unit}`,
      packages: s.package_count, weight_kg: s.total_weight_kg, priority: s.priority, expected: s.expected_delivery_date,
      delivered_at: s.delivered_at ?? '', created_at: s.created_at, demo_record: s.is_demo,
    })))

  return (
    <div>
      <PageHeader
        title="Shipments"
        sub={role === 'customer' ? 'Shipments addressed to your verified email.' : role === 'seller' ? 'Every shipment request your business has made.' : 'Every shipment your role is allowed to see. The list updates on its own.'}
        actions={
          <GlassButtonGroup aria-label="Export">
            <GlassButtonGroupItem onClick={exportCsv} disabled={!rows.length}><HugeiconsIcon icon={FileExportIcon} /> CSV</GlassButtonGroupItem>
            <GlassButtonGroupItem onClick={() => window.print()} disabled={!rows.length}><HugeiconsIcon icon={PrinterIcon} /> Print</GlassButtonGroupItem>
          </GlassButtonGroup>
        }
      />
      <div className="no-print mb-4 flex flex-col gap-3">
        <div className="overflow-x-auto pb-1">
          <GlassTabs aria-label="Filter by stage" value={group} onValueChange={setGroup}
            options={[
              { value: 'all', label: 'All' }, { value: 'pending', label: 'Pending' }, { value: 'active', label: 'Active' },
              { value: 'delivered', label: 'Delivered' }, { value: 'exceptions', label: 'Exceptions' }, { value: 'closed', label: 'Rejected / cancelled' },
            ]} />
        </div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px_200px]">
          <label className="flex flex-col gap-1.5">
            <span className="px-1 text-[13px] font-[600] text-ink-2">Filter this list</span>
            <input className="qt-field h-12" placeholder="Tracking ID, customer, city, paper…" value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          {role !== 'customer' && (
            <SelectField label="Hub" value={hub} onChange={setHub} options={[{ value: 'any', label: 'Any hub' }, ...(hubs.data ?? []).map((h) => ({ value: h.id, label: h.name }))]} />
          )}
          <SelectField label="Sort" value={sort} onChange={(v) => setSort(v as Sort)} options={[{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'due', label: 'Due soonest' }]} />
        </div>
      </div>
      {ships.error ? <Notice tone="bad">{errorText(ships.error)}</Notice> : (
        <Panel pad={false} title={`${rows.length} shipment${rows.length === 1 ? '' : 's'}`}>
          {ships.loading && !ships.data ? <div className="p-4"><Skeleton /></div> : (
            <ShipmentTable rows={rows} hubs={hubs.data ?? []} showSeller={role !== 'customer'} empty={<div className="p-4"><Empty title="No shipments match">Change the filters above, or wait: new shipments appear here the moment they are created.</Empty></div>} />
          )}
        </Panel>
      )}
    </div>
  )
}
