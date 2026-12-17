import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, LabelList } from 'recharts'
import { HugeiconsIcon } from '@hugeicons/react'
import { FileExportIcon, PrinterIcon } from '@hugeicons/core-free-icons'
import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { supabase } from '@/lib/supabase'
import { useHubs, useShipments } from '@/hooks/useData'
import { useLiveQuery } from '@/hooks/useRealtime'
import { useTheme } from '@/hooks/useTheme'
import { downloadCsv } from '@/lib/format'
import { ACTIVE_STATUSES, isOverdue, MOVING_STATUSES, STATUS_LABEL } from '@/lib/status'
import { Empty, Figures, PageHeader, Panel, Skeleton, Table } from '@/components/ui'
import type { Shipment, ShipmentStatus } from '@/types/app'

// Validated with the dataviz palette checker: slot 1 (blue) and slot 3 (aqua), light and dark.
const SERIES = { light: ['#257de0', '#00b894'], dark: ['#338ced', '#00a888'] }

// Local calendar day (the person's own timezone), not UTC.
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const localDay = (iso: string) => dayKey(new Date(iso))

export function Analytics() {
  const ships = useShipments()
  const hubs = useHubs()
  const { theme } = useTheme()
  const c = SERIES[theme]
  const ink = theme === 'dark' ? '#8ea3c1' : '#5f6f88'
  const grid = theme === 'dark' ? '#1c2f55' : '#e6edf4'
  const today = new Date()
  const [from, setFrom] = useState(dayKey(new Date(today.getTime() - 29 * 864e5)))
  const [to, setTo] = useState(dayKey(today))
  const [asTable, setAsTable] = useState(false)

  const pickupTimes = useLiveQuery(async () => {
    const { data } = await supabase.from('custody_handovers').select('shipment_id, created_at, status_at_handover').eq('status_at_handover', 'picked_up')
    return new Map((data ?? []).map((r) => [r.shipment_id, r.created_at]))
  }, ['custody_handovers'])

  const inRange = useMemo(
    () => (ships.data ?? []).filter((s) => localDay(s.created_at) >= from && localDay(s.created_at) <= to),
    [ships.data, from, to],
  )

  const m = useMemo(() => {
    const rows = inRange
    const delivered = rows.filter((s) => s.status === 'delivered')
    const onTime = delivered.filter((s) => !isOverdue(s))
    const byStatus = (Object.keys(STATUS_LABEL) as ShipmentStatus[]).map((st) => ({ status: STATUS_LABEL[st], count: rows.filter((s) => s.status === st).length })).filter((r) => r.count)
    // daily activity: created vs delivered on each day in range
    const days: { day: string; label: string; created: number; delivered: number }[] = []
    for (let d = new Date(from + 'T00:00'); dayKey(d) <= to; d = new Date(d.getTime() + 864e5)) {
      const k = dayKey(d)
      days.push({
        day: k,
        label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        created: rows.filter((s) => localDay(s.created_at) === k).length,
        delivered: (ships.data ?? []).filter((s) => s.delivered_at && localDay(s.delivered_at) === k).length,
      })
      if (days.length > 120) break
    }
    const byHub = (hubs.data ?? []).map((h) => ({ hub: h.city, name: h.name, count: rows.filter((s) => s.origin_hub_id === h.id || s.destination_hub_id === h.id).length })).filter((r) => r.count)
    const hours = delivered
      .map((s) => {
        const p = pickupTimes.data?.get(s.id)
        return p && s.delivered_at ? (new Date(s.delivered_at).getTime() - new Date(p).getTime()) / 36e5 : null
      })
      .filter((h): h is number => h !== null)
    const avgHours = hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : null
    return { rows, delivered, onTime, byStatus, days, byHub, avgHours, handled: hours.length }
  }, [inRange, ships.data, hubs.data, pickupTimes.data, from, to])

  const exportCsv = () =>
    downloadCsv(`quadtrack-analytics-${from}-to-${to}.csv`, m.days.map((d) => ({ date: d.day, shipments_created: d.created, shipments_delivered: d.delivered })))

  if (ships.loading && !ships.data) return <Skeleton rows={6} />
  const pct = m.delivered.length ? Math.round((m.onTime.length / m.delivered.length) * 100) : null
  const tip = { contentStyle: { background: theme === 'dark' ? '#0c1a36' : '#fff', border: `1px solid ${grid}`, borderRadius: 10, fontSize: 13 }, labelStyle: { color: ink } }

  return (
    <div>
      <PageHeader title="Analytics" sub="Computed from shipment records in the database, live. Nothing here is estimated or hard-coded."
        actions={
          <GlassButtonGroup aria-label="Export">
            <GlassButtonGroupItem onClick={exportCsv}><HugeiconsIcon icon={FileExportIcon} /> CSV</GlassButtonGroupItem>
            <GlassButtonGroupItem onClick={() => window.print()}><HugeiconsIcon icon={PrinterIcon} /> Print</GlassButtonGroupItem>
          </GlassButtonGroup>
        } />
      {/* filters: one row, above every chart */}
      <div className="no-print mb-5 flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1.5 text-[13px] font-[600] text-ink-2">From
          <input type="date" className="qt-field h-11 w-44" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-[600] text-ink-2">To
          <input type="date" className="qt-field h-11 w-44" value={to} min={from} max={dayKey(today)} onChange={(e) => e.target.value && setTo(e.target.value)} />
        </label>
        <div className="pb-1.5"><Switch label="Show as tables" checked={asTable} onChange={setAsTable} /></div>
      </div>

      <Figures items={[
        { label: 'Shipments in range', value: m.rows.length },
        { label: 'Pending approval', value: m.rows.filter((s) => s.status === 'pending_approval').length, tone: 'warn' },
        { label: 'In transit', value: m.rows.filter((s) => MOVING_STATUSES.includes(s.status)).length, tone: 'live' },
        { label: 'Delivered', value: m.delivered.length, tone: 'good' },
        { label: 'Overdue', value: m.rows.filter((s) => isOverdue(s) && s.status !== 'delivered').length, tone: 'bad' },
        { label: 'On-time delivery', value: pct === null ? '—' : `${pct}%`, hint: 'Delivered on or before the expected date, of all delivered shipments in range' },
        { label: 'Avg pickup to receipt', value: m.avgHours === null ? '—' : `${m.avgHours.toFixed(1)} h`, hint: `Across ${m.handled} delivered shipments with a recorded pickup` },
      ]} />

      {m.rows.length === 0 ? <Empty title="No shipments in this date range">Widen the range, or create shipments to see activity here.</Empty> : (
        <div className="grid gap-5 xl:grid-cols-2">
          <Panel title="Daily activity: created and delivered" className="xl:col-span-2">
            {asTable ? (
              <Table head={['Date', 'Created', 'Delivered']}>{m.days.filter((d) => d.created || d.delivered).map((d) => <tr key={d.day}><td>{d.label}</td><td>{d.created}</td><td>{d.delivered}</td></tr>)}</Table>
            ) : (
              <>
                <div className="mb-2 flex gap-4 text-[12.5px] text-ink-2" aria-hidden>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: c[0] }} />Created</span>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: c[1] }} />Delivered</span>
                </div>
                <div className="h-64" role="img" aria-label="Line chart of shipments created and delivered per day">
                  <ResponsiveContainer>
                    <LineChart data={m.days} margin={{ top: 8, right: 16, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke={grid} vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: ink, fontSize: 12 }} tickLine={false} axisLine={{ stroke: grid }} minTickGap={24} />
                      <YAxis allowDecimals={false} tick={{ fill: ink, fontSize: 12 }} tickLine={false} axisLine={false} />
                      <Tooltip {...tip} cursor={{ stroke: ink, strokeDasharray: '3 3' }} />
                      <Line dataKey="created" name="Created" stroke={c[0]} strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: theme === 'dark' ? '#0c1a36' : '#fff' }} />
                      <Line dataKey="delivered" name="Delivered" stroke={c[1]} strokeWidth={2} dot={false} activeDot={{ r: 5, strokeWidth: 2, stroke: theme === 'dark' ? '#0c1a36' : '#fff' }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </Panel>
          <Panel title="Status distribution">
            {asTable ? (
              <Table head={['Status', 'Shipments']}>{m.byStatus.map((r) => <tr key={r.status}><td>{r.status}</td><td>{r.count}</td></tr>)}</Table>
            ) : (
              <div style={{ height: Math.max(160, m.byStatus.length * 34) }} role="img" aria-label="Bar chart of shipments by status">
                <ResponsiveContainer>
                  <BarChart data={m.byStatus} layout="vertical" margin={{ top: 0, right: 36, left: 8, bottom: 0 }} barCategoryGap={6}>
                    <XAxis type="number" hide allowDecimals={false} />
                    <YAxis type="category" dataKey="status" width={150} tick={{ fill: ink, fontSize: 12 }} tickLine={false} axisLine={false} />
                    <Tooltip {...tip} cursor={{ fill: grid }} />
                    <Bar dataKey="count" name="Shipments" fill={c[0]} radius={[0, 4, 4, 0]} maxBarSize={20}>
                      <LabelList dataKey="count" position="right" fill={ink} fontSize={12} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Panel>
          <Panel title="Shipments through each hub">
            {m.byHub.length === 0 ? <p className="text-[14px] text-ink-3">No shipment in this range is routed through a hub yet.</p> : asTable ? (
              <Table head={['Hub', 'Shipments']}>{m.byHub.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.count}</td></tr>)}</Table>
            ) : (
              <div style={{ height: Math.max(160, m.byHub.length * 40) }} role="img" aria-label="Bar chart of shipments per hub">
                <ResponsiveContainer>
                  <BarChart data={m.byHub} layout="vertical" margin={{ top: 0, right: 36, left: 8, bottom: 0 }} barCategoryGap={8}>
                    <XAxis type="number" hide allowDecimals={false} />
                    <YAxis type="category" dataKey="hub" width={100} tick={{ fill: ink, fontSize: 12 }} tickLine={false} axisLine={false} />
                    <Tooltip {...tip} cursor={{ fill: grid }} formatter={(v) => [v, 'Shipments']} labelFormatter={(_, p) => p?.[0]?.payload?.name ?? ''} />
                    <Bar dataKey="count" fill={c[0]} radius={[0, 4, 4, 0]} maxBarSize={20}>
                      <LabelList dataKey="count" position="right" fill={ink} fontSize={12} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Panel>
          <Panel title="Open exceptions in range" className="xl:col-span-2">
            <ExceptionList rows={m.rows.filter((s) => (s.is_delayed || s.has_open_issue || s.integrity_flag || isOverdue(s)) && ACTIVE_STATUSES.includes(s.status))} />
          </Panel>
        </div>
      )}
    </div>
  )
}

function ExceptionList({ rows }: { rows: Shipment[] }) {
  if (!rows.length) return <p className="text-[14px] text-ink-3">No open exceptions.</p>
  return (
    <Table head={['Tracking ID', 'Status', 'Why it is listed']}>
      {rows.map((s) => (
        <tr key={s.id}>
          <td><a className="wide font-[700] underline" href={`/shipments/${s.tracking_id}`}>{s.tracking_id}</a></td>
          <td>{STATUS_LABEL[s.status]}</td>
          <td>{[s.is_delayed && `Delayed: ${s.delay_reason}`, s.has_open_issue && 'Open issue', s.integrity_flag && 'Integrity warning', isOverdue(s) && 'Past expected date'].filter(Boolean).join(' · ')}</td>
        </tr>
      ))}
    </Table>
  )
}
