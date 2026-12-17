import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router'
import { GlassButton } from '@/components/liquid-glass'
import { AuthProvider, useAuth } from '@/hooks/useAuth'
import { RealtimeProvider } from '@/hooks/useRealtime'
import { configured } from '@/lib/config'
import { ROLE_HOME } from '@/lib/status'
import { AppShell } from '@/components/layout/AppShell'
import { Notice, Skeleton, Wordmark } from '@/components/ui'
import { SignIn } from '@/features/auth/SignIn'
import { SignUp } from '@/features/auth/SignUp'
import { AuthCallback, ForgotPassword, ResetPassword } from '@/features/auth/Recovery'
import type { AppRole } from '@/types/app'

// Pages load on demand so the sign-in screen stays light.
const ProfilePage = lazy(() => import('@/features/auth/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const ShipmentsPage = lazy(() => import('@/features/tracking/ShipmentsPage').then((m) => ({ default: m.ShipmentsPage })))
const ShipmentDetail = lazy(() => import('@/features/tracking/ShipmentDetail').then((m) => ({ default: m.ShipmentDetail })))
const ScanPage = lazy(() => import('@/features/tracking/ScanPage').then((m) => ({ default: m.ScanPage })))
const TrackRedirect = lazy(() => import('@/features/tracking/ScanPage').then((m) => ({ default: m.TrackRedirect })))
const NotificationsPage = lazy(() => import('@/features/notifications/NotificationsPage').then((m) => ({ default: m.NotificationsPage })))
const SellerDashboard = lazy(() => import('@/features/sellers/SellerPages').then((m) => ({ default: m.SellerDashboard })))
const CreateShipment = lazy(() => import('@/features/sellers/SellerPages').then((m) => ({ default: m.CreateShipment })))
const SellerProfile = lazy(() => import('@/features/sellers/SellerPages').then((m) => ({ default: m.SellerProfile })))
const CoordinatorDashboard = lazy(() => import('@/features/coordinators').then((m) => ({ default: m.CoordinatorDashboard })))
const HubDashboard = lazy(() => import('@/features/hubs').then((m) => ({ default: m.HubDashboard })))
const DeliveryDashboard = lazy(() => import('@/features/delivery').then((m) => ({ default: m.DeliveryDashboard })))
const PartnerProfile = lazy(() => import('@/features/delivery').then((m) => ({ default: m.PartnerProfile })))
const CustomerDashboard = lazy(() => import('@/features/customers').then((m) => ({ default: m.CustomerDashboard })))
const Analytics = lazy(() => import('@/features/admin/Analytics').then((m) => ({ default: m.Analytics })))
const Admin = {
  Dashboard: lazy(() => import('@/features/admin/AdminPages').then((m) => ({ default: m.AdminDashboard }))),
  Super: lazy(() => import('@/features/admin/AdminPages').then((m) => ({ default: m.SuperAdminDashboard }))),
  Verifications: lazy(() => import('@/features/admin/AdminPages').then((m) => ({ default: m.Verifications }))),
  Users: lazy(() => import('@/features/admin/AdminPages').then((m) => ({ default: m.UsersPage }))),
  Hubs: lazy(() => import('@/features/admin/AdminPages').then((m) => ({ default: m.HubsPage }))),
  Audit: lazy(() => import('@/features/admin/AdminPages').then((m) => ({ default: m.AuditPage }))),
  Email: lazy(() => import('@/features/admin/AdminPages').then((m) => ({ default: m.EmailPage }))),
  Settings: lazy(() => import('@/features/admin/AdminPages').then((m) => ({ default: m.SettingsPage }))),
}

const ADMINS: AppRole[] = ['admin', 'super_admin']
const STAFF: AppRole[] = ['admin', 'super_admin', 'coordinator']

function FullScreen({ children }: { children: ReactNode }) {
  return <div className="grid min-h-full place-items-center p-6"><div className="w-full max-w-md">{children}</div></div>
}

/** Signed in, active, and (when given) one of the allowed roles. Otherwise redirect. */
function Guard({ roles, children }: { roles?: AppRole[]; children: ReactNode }) {
  const { session, role, loading, suspended, signOut } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreen><Skeleton rows={3} /></FullScreen>
  if (!session) return <Navigate to="/signin" replace state={{ from: location.pathname }} />
  if (suspended)
    return (
      <FullScreen>
        <Wordmark className="mb-6" />
        <Notice tone="bad" title="Account suspended">An administrator has suspended this account. Contact your QUADTRACK administrator.</Notice>
        <GlassButton className="mt-4" onClick={signOut}>Sign out</GlassButton>
      </FullScreen>
    )
  if (!role) return <FullScreen><Notice tone="warn" title="Setting up your account">Your role is not available yet. Refresh in a moment.</Notice><GlassButton className="mt-4" onClick={signOut}>Sign out</GlassButton></FullScreen>
  if (roles && !roles.includes(role)) return <Navigate to={ROLE_HOME[role]} replace />
  return <>{children}</>
}

function Home() {
  const { session, role, loading } = useAuth()
  if (loading) return <FullScreen><Skeleton rows={3} /></FullScreen>
  if (!session) return <Navigate to="/signin" replace />
  return <Navigate to={role ? ROLE_HOME[role] : '/profile'} replace />
}

function NotFound() {
  return (
    <FullScreen>
      <Wordmark className="mb-6" />
      <h1 className="semi-wide text-[24px] font-[700]">No page at this address</h1>
      <p className="mt-2 text-[14px] text-ink-3">Check the link, or go back to your dashboard.</p>
      <GlassButton asChild className="mt-4"><Link to="/">Go to my dashboard</Link></GlassButton>
    </FullScreen>
  )
}

function NotConfigured() {
  return (
    <FullScreen>
      <Wordmark className="mb-6" />
      <Notice tone="warn" title="Supabase is not configured">
        Copy <code>.env.example</code> to <code>.env.local</code>, fill in <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>, then restart <code>npm run dev</code>.
      </Notice>
    </FullScreen>
  )
}

export default function App() {
  if (!configured) return <NotConfigured />
  return (
    <BrowserRouter>
      <AuthProvider>
        <RealtimeProvider>
          <Suspense fallback={<FullScreen><Skeleton rows={3} /></FullScreen>}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/signin" element={<SignIn />} />
              <Route path="/signup" element={<SignUp />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/track/:trackingId" element={<Guard><TrackRedirect /></Guard>} />

              <Route element={<Guard><AppShell /></Guard>}>
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/shipments" element={<ShipmentsPage />} />
                <Route path="/shipments/:trackingId" element={<ShipmentDetail />} />
                <Route path="/scan" element={<ScanPage />} />

                <Route path="/super" element={<Guard roles={['super_admin']}><Admin.Super /></Guard>} />
                <Route path="/super/settings" element={<Guard roles={['super_admin']}><Admin.Settings /></Guard>} />
                <Route path="/admin" element={<Guard roles={ADMINS}><Admin.Dashboard /></Guard>} />
                <Route path="/admin/verifications" element={<Guard roles={ADMINS}><Admin.Verifications /></Guard>} />
                <Route path="/admin/users" element={<Guard roles={ADMINS}><Admin.Users /></Guard>} />
                <Route path="/admin/hubs" element={<Guard roles={ADMINS}><Admin.Hubs /></Guard>} />
                <Route path="/admin/audit" element={<Guard roles={ADMINS}><Admin.Audit /></Guard>} />
                <Route path="/admin/email" element={<Guard roles={ADMINS}><Admin.Email /></Guard>} />
                <Route path="/analytics" element={<Guard roles={STAFF}><Analytics /></Guard>} />

                <Route path="/coordinator" element={<Guard roles={['coordinator']}><CoordinatorDashboard /></Guard>} />
                <Route path="/seller" element={<Guard roles={['seller']}><SellerDashboard /></Guard>} />
                <Route path="/seller/new" element={<Guard roles={['seller']}><CreateShipment /></Guard>} />
                <Route path="/seller/profile" element={<Guard roles={['seller']}><SellerProfile /></Guard>} />
                <Route path="/hub" element={<Guard roles={['hub_operator']}><HubDashboard /></Guard>} />
                <Route path="/delivery" element={<Guard roles={['delivery_partner']}><DeliveryDashboard /></Guard>} />
                <Route path="/delivery/profile" element={<Guard roles={['delivery_partner']}><PartnerProfile /></Guard>} />
                <Route path="/customer" element={<Guard roles={['customer']}><CustomerDashboard /></Guard>} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </RealtimeProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
