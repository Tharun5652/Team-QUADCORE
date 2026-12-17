import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Logout01Icon, Menu01Icon, Moon02Icon, Notification01Icon, PackageIcon, SidebarLeftIcon, Sun03Icon, Cancel01Icon,
} from '@hugeicons/core-free-icons'
import { GlassButton } from '@/components/liquid-glass'
import { GlassSearch, type GlassSearchLayer } from '@/components/liquid-glass/glass-search'
import { GlassToaster, toast } from '@/components/liquid-glass/glass-toast'
import { GlassMenu, GlassMenuContent, GlassMenuItem, GlassMenuLabel, GlassMenuSeparator, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { useAuth } from '@/hooks/useAuth'
import { useRealtime } from '@/hooks/useRealtime'
import { useNotifications, useSetting, useShipments } from '@/hooks/useData'
import { useTheme } from '@/hooks/useTheme'
import { ROLE_LABEL, STATUS_LABEL } from '@/lib/status'
import { fmtAgo, fmtTime } from '@/lib/format'
import { api } from '@/services/api'
import { cx, Wordmark } from '@/components/ui'
import { NAV } from './nav'
import type { AppNotification } from '@/types/app'

function ConnectionStatus() {
  const { status, lastSyncAt, lastEventAt, error, reconnect } = useRealtime()
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 15000)
    return () => clearInterval(t)
  }, [])
  const label = { connecting: 'Connecting', live: 'Live', reconnecting: 'Reconnecting', offline: 'Offline', error: 'Connection lost' }[status]
  const color = status === 'live' ? 'bg-emerald' : status === 'connecting' || status === 'reconnecting' ? 'bg-amber' : 'bg-signal'
  const title = [
    `Realtime: ${label}`,
    lastSyncAt && `Last synchronised ${fmtTime(lastSyncAt)}`,
    lastEventAt && `Last change received ${fmtTime(lastEventAt)}`,
    error,
  ].filter(Boolean).join('\n')
  return (
    <div className="flex items-center gap-2 text-[12.5px] text-ink-2" title={title} role="status" aria-live="polite">
      <span className={cx('size-2 rounded-full', color, status === 'live' && 'qt-live !shadow-none')} />
      <span className="hidden font-[550] sm:inline">{label}</span>
      <span className="hidden text-ink-3 xl:inline">{lastSyncAt ? `synced ${fmtTime(lastSyncAt)}` : ''}</span>
      {(status === 'error' || status === 'offline') && (
        <button className="font-[600] text-cyan-ink underline dark:text-cyan" onClick={reconnect}>
          Retry
        </button>
      )}
    </div>
  )
}

function NotificationDrawer({ open, onClose, items }: { open: boolean; onClose: () => void; items: AppNotification[] }) {
  const navigate = useNavigate()
  const unread = items.filter((n) => !n.read_at).length
  if (!open) return null
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-label="Notifications">
      <button className="absolute inset-0 bg-midnight/30" aria-label="Close notifications" onClick={onClose} />
      <aside className="absolute top-0 right-0 flex h-full w-[min(26rem,100vw)] flex-col border-l border-line bg-panel shadow-2xl motion-safe:animate-[fadeIn_.2s_ease]">
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-[15px] font-[650]">Notifications</h2>
            <p className="text-[12.5px] text-ink-3">{unread} unread</p>
          </div>
          <div className="flex items-center gap-2">
            <GlassButton size="sm" disabled={!unread} onClick={() => api.markRead()}>
              Mark all as read
            </GlassButton>
            <GlassButton size="sm" aria-label="Close" className="w-8 !px-0" icon={<HugeiconsIcon icon={Cancel01Icon} />} onClick={onClose} />
          </div>
        </header>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {items.length === 0 && <li className="p-6 text-[14px] text-ink-3">Nothing yet. Shipment updates for you appear here as they happen.</li>}
          {items.slice(0, 60).map((n) => (
            <li key={n.id} className="border-b border-line">
              <button
                className="flex w-full gap-3 px-4 py-3 text-left hover:bg-panel-2"
                onClick={() => {
                  if (!n.read_at) api.markRead([n.id])
                  if (n.link) navigate(n.link)
                  onClose()
                }}
              >
                <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-cyan')} />
                <span className="min-w-0">
                  <span className="block text-[14px] font-[600]">{n.title}</span>
                  <span className="block text-[13px] text-ink-2">{n.body}</span>
                  <span className="block text-[12px] text-ink-3">{fmtAgo(n.created_at)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <footer className="border-t border-line p-3">
          <button className="text-[13px] font-[600] underline" onClick={() => { navigate('/notifications'); onClose() }}>
            See full history
          </button>
        </footer>
      </aside>
    </div>
  )
}

export function AppShell() {
  const { role, profile, signOut } = useAuth()
  const { theme, toggle } = useTheme()
  const { subscribe } = useRealtime()
  const navigate = useNavigate()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('qt-nav') === 'collapsed')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const handleSignOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut()
      navigate('/signin', { replace: true })
    } catch {
      toast.warning('Could not sign out', { description: 'Please try again.' })
    } finally {
      setSigningOut(false)
    }
  }
  const notes = useNotifications()
  const ships = useShipments()
  const banner = useSetting<string>('maintenance_banner', '')
  const seen = useRef(new Set<string>())
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 640px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  useEffect(() => setMobileOpen(false), [location.pathname])
  useEffect(() => {
    try { localStorage.setItem('qt-nav', collapsed ? 'collapsed' : 'open') } catch { /* ignore */ }
  }, [collapsed])

  // Live shipment alerts: a toast for each notification that arrives while the app is open.
  useEffect(
    () =>
      subscribe(['notifications'], (c) => {
        if (c.eventType !== 'INSERT') return
        const n = c.new as unknown as AppNotification
        if (seen.current.has(n.id)) return
        seen.current.add(n.id)
        const bad = /delay|issue|integrity|rejected/.test(n.type)
        ;(bad ? toast.warning : toast.info)(n.title, { description: n.body })
      }),
    [subscribe],
  )

  const unread = (notes.data ?? []).filter((n) => !n.read_at).length
  const items = role ? NAV[role] : []

  const layers = useMemo<GlassSearchLayer[]>(
    () => [
      {
        value: 'shipments',
        label: 'Shipments',
        icon: <HugeiconsIcon icon={PackageIcon} />,
        items: (ships.data ?? []).map((s) => ({
          value: s.tracking_id,
          label: s.tracking_id,
          description: `${s.origin_city} to ${s.destination_city} · ${STATUS_LABEL[s.status]} · ${s.customer_name}`,
          keywords: [s.customer_name, s.origin_city, s.destination_city, s.paper_type, STATUS_LABEL[s.status]],
        })),
      },
    ],
    [ships.data],
  )

  return (
    <div className="flex h-full">
      {/* sidebar: plain, readable; collapsible on desktop, a drawer on phones */}
      {mobileOpen && <button className="fixed inset-0 z-30 bg-midnight/40 lg:hidden" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
      <aside
        className={cx(
          'no-print fixed inset-y-0 left-0 z-30 flex flex-col border-r border-line bg-rail transition-[width,transform] duration-300 ease-[var(--ease-out)] lg:static lg:translate-x-0',
          collapsed ? 'lg:w-[72px]' : 'lg:w-64',
          mobileOpen ? 'w-72 translate-x-0' : 'w-72 -translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between px-4">
          {collapsed ? <span className="hidden lg:block"><Wordmark className="[&>span:last-child]:hidden" /></span> : null}
          <span className={cx(collapsed && 'lg:hidden')}><Wordmark /></span>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-2" aria-label="Main">
          <ul className="space-y-0.5">
            {items.map((it) => (
              <li key={it.to}>
                <NavLink
                  to={it.to}
                  end={it.end}
                  title={collapsed ? it.label : undefined}
                  className={({ isActive }) =>
                    cx(
                      'relative flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-[550] text-ink-2 hover:bg-panel-2 hover:text-ink',
                      isActive && 'bg-glacier/60 text-ink dark:bg-harbor/60',
                      collapsed && 'lg:justify-center lg:px-0',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-cyan" />}
                      <HugeiconsIcon icon={it.icon} className="size-[18px] shrink-0" />
                      <span className={cx(collapsed && 'lg:sr-only')}>{it.label}</span>
                      {it.to === '/notifications' && unread > 0 && (
                        <span className={cx('ml-auto rounded-full bg-cyan px-1.5 text-[11px] font-[700] text-midnight', collapsed && 'lg:hidden')}>{unread}</span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className={cx('border-t border-line p-3', collapsed && 'lg:px-2')}>
          <div className={cx('mb-2 min-w-0 px-1', collapsed && 'lg:hidden')}>
            <div className="truncate text-[13.5px] font-[600]">{profile?.full_name || profile?.email}</div>
            <div className="text-[12px] text-ink-3">{role ? ROLE_LABEL[role] : ''}</div>
          </div>
          <button
            type="button"
            title="Sign out"
            aria-label="Sign out"
            disabled={signingOut}
            onClick={handleSignOut}
            className={cx('mb-1 flex h-10 w-full items-center gap-2 rounded-lg px-2 text-[13px] font-[600] text-signal hover:bg-panel-2 disabled:opacity-50', collapsed && 'lg:justify-center lg:px-0')}
          >
            <HugeiconsIcon icon={Logout01Icon} className="size-[18px] shrink-0" />
            <span className={cx(collapsed && 'lg:sr-only')}>{signingOut ? 'Signing out…' : 'Sign out'}</span>
          </button>
          <button
            className="hidden h-9 w-full items-center gap-2 rounded-lg px-2 text-[13px] text-ink-3 hover:bg-panel-2 lg:flex"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <HugeiconsIcon icon={SidebarLeftIcon} className="size-[18px]" />
            <span className={cx(collapsed && 'sr-only')}>Collapse</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print relative z-20 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-page/90 px-3 backdrop-blur sm:gap-3 sm:px-5">
          <GlassButton className="w-10 !px-0 lg:hidden" aria-label="Open menu" icon={<HugeiconsIcon icon={Menu01Icon} />} onClick={() => setMobileOpen(true)} />
          <div className="min-w-0 flex-1">
            <GlassSearch
              label="Search shipments"
              placeholder={narrow ? 'Search' : 'Search tracking ID, customer or city'}
              layers={layers}
              limit={8}
              className="w-full max-w-md"
              empty="No shipment you can see matches that."
              onAction={(item) => navigate(`/shipments/${item.value}`)}
            />
          </div>
          <ConnectionStatus />
          <div className="relative">
            <GlassButton
              className="w-10 !px-0"
              aria-label={`Notifications, ${unread} unread`}
              icon={<HugeiconsIcon icon={Notification01Icon} />}
              onClick={() => setDrawer(true)}
            />
            {unread > 0 && (
              <span className="pointer-events-none absolute -top-1 -right-1 min-w-5 rounded-full bg-cyan px-1 text-center text-[11px] leading-5 font-[750] text-midnight">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </div>
          <GlassButton className="w-10 !px-0" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            icon={<HugeiconsIcon icon={theme === 'dark' ? Sun03Icon : Moon02Icon} />} onClick={toggle} />
          <button type="button" title="Sign out" aria-label="Sign out" disabled={signingOut}
            onClick={handleSignOut}
            className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-line px-2 text-[13px] font-[600] text-signal hover:bg-panel-2 disabled:opacity-50 sm:px-3">
            <HugeiconsIcon icon={Logout01Icon} className="size-[18px]" />
            <span className="hidden md:inline">{signingOut ? 'Signing out…' : 'Sign out'}</span>
          </button>
          <GlassMenu>
            <GlassMenuTrigger className="h-10 rounded-full px-3 text-[13px] font-[650]" aria-label="Account menu">
              {(profile?.full_name || profile?.email || '?').slice(0, 1).toUpperCase()}
            </GlassMenuTrigger>
            <GlassMenuContent side="bottom" align="end">
              <GlassMenuLabel>{profile?.email}</GlassMenuLabel>
              <GlassMenuItem onSelect={() => navigate('/profile')}>Profile</GlassMenuItem>
              <GlassMenuItem onSelect={() => navigate('/notifications')}>Notification history</GlassMenuItem>
              <GlassMenuSeparator />
              <GlassMenuItem destructive onSelect={handleSignOut}>
                <HugeiconsIcon icon={Logout01Icon} /> Sign out
              </GlassMenuItem>
            </GlassMenuContent>
          </GlassMenu>
        </header>
        {banner && <div className="no-print border-b border-amber/40 bg-amber/10 px-5 py-2 text-[13.5px]">{banner}</div>}
        <main className="print-area min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1280px]">
            <Outlet />
          </div>
        </main>
      </div>

      <NotificationDrawer open={drawer} onClose={() => setDrawer(false)} items={notes.data ?? []} />
      <GlassToaster title="Live updates" side="bottom" align="end" />
    </div>
  )
}
