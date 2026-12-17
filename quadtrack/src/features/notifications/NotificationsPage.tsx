import { useState } from 'react'
import { Link } from 'react-router'
import { GlassActionButton, GlassTabs } from '@/components/liquid-glass'
import { useNotifications } from '@/hooks/useData'
import { api } from '@/services/api'
import { fmtDateTime } from '@/lib/format'
import { cx, Empty, PageHeader, Panel, Skeleton } from '@/components/ui'

export function NotificationsPage() {
  const notes = useNotifications()
  const [show, setShow] = useState<'all' | 'unread'>('all')
  const all = notes.data ?? []
  const rows = show === 'unread' ? all.filter((n) => !n.read_at) : all
  const unread = all.filter((n) => !n.read_at).length
  return (
    <div className="max-w-3xl">
      <PageHeader title="Notifications" sub="Every update sent to you, newest first. New ones arrive here without refreshing."
        actions={<GlassActionButton disabled={!unread} pendingLabel="Marking" successLabel="All read" resetAfter={1500} onAction={() => api.markRead()}>Mark all as read</GlassActionButton>} />
      <div className="mb-4">
        <GlassTabs aria-label="Show" value={show} onValueChange={setShow} options={[{ value: 'all', label: `All (${all.length})` }, { value: 'unread', label: `Unread (${unread})` }]} />
      </div>
      <Panel pad={false}>
        {notes.loading && !notes.data ? <div className="p-4"><Skeleton /></div> : rows.length === 0 ? (
          <div className="p-4"><Empty title={show === 'unread' ? 'You are all caught up' : 'No notifications yet'}>Updates about shipments you are part of will appear here.</Empty></div>
        ) : (
          <ul>
            {rows.map((n) => (
              <li key={n.id} className={cx('flex gap-3 border-b border-line px-4 py-3 last:border-0', !n.read_at && 'bg-cyan/[0.04]')}>
                <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', n.read_at ? 'bg-line-strong' : 'bg-cyan')} aria-label={n.read_at ? 'Read' : 'Unread'} />
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-[600]">{n.title}</div>
                  <div className="text-[13.5px] text-ink-2">{n.body}</div>
                  <div className="mt-0.5 flex gap-3 text-[12.5px] text-ink-3">
                    {fmtDateTime(n.created_at)}
                    {n.link && <Link className="underline" to={n.link} onClick={() => !n.read_at && api.markRead([n.id])}>Open</Link>}
                    {!n.read_at && <button className="underline" onClick={() => api.markRead([n.id])}>Mark as read</button>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
