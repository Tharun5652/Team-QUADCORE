import {
  Analytics01Icon, Building03Icon, CheckListIcon, DashboardSquare01Icon, DocumentValidationIcon, Mail01Icon,
  Notification01Icon, PackageIcon, PlusSignIcon, QrCodeIcon, Settings02Icon, Shield01Icon, Store01Icon,
  TruckDeliveryIcon, UserCircleIcon, UserMultipleIcon,
} from '@hugeicons/core-free-icons'
import type { AppRole } from '@/types/app'

export type NavItem = { to: string; label: string; icon: typeof PackageIcon; end?: boolean }

const shipments: NavItem = { to: '/shipments', label: 'Shipments', icon: PackageIcon }
const scan: NavItem = { to: '/scan', label: 'Scan / find', icon: QrCodeIcon }
const analytics: NavItem = { to: '/analytics', label: 'Analytics', icon: Analytics01Icon }
const notifications: NavItem = { to: '/notifications', label: 'Notifications', icon: Notification01Icon }
const profile: NavItem = { to: '/profile', label: 'Profile', icon: UserCircleIcon }

const adminOps: NavItem[] = [
  { to: '/admin/verifications', label: 'Verifications', icon: DocumentValidationIcon },
  { to: '/admin/users', label: 'Users & roles', icon: UserMultipleIcon },
  shipments,
  { to: '/admin/hubs', label: 'Hubs', icon: Building03Icon },
  analytics,
  { to: '/admin/email', label: 'Email delivery', icon: Mail01Icon },
  { to: '/admin/audit', label: 'Audit log', icon: Shield01Icon },
  scan,
]

export const NAV: Record<AppRole, NavItem[]> = {
  super_admin: [
    { to: '/super', label: 'Platform overview', icon: DashboardSquare01Icon, end: true },
    ...adminOps,
    { to: '/super/settings', label: 'Settings', icon: Settings02Icon },
    notifications,
    profile,
  ],
  admin: [{ to: '/admin', label: 'Operations', icon: DashboardSquare01Icon, end: true }, ...adminOps, notifications, profile],
  coordinator: [
    { to: '/coordinator', label: 'Control desk', icon: CheckListIcon, end: true },
    shipments,
    scan,
    analytics,
    notifications,
    profile,
  ],
  seller: [
    { to: '/seller', label: 'Overview', icon: DashboardSquare01Icon, end: true },
    { to: '/seller/new', label: 'New shipment', icon: PlusSignIcon },
    shipments,
    { to: '/seller/profile', label: 'Business profile', icon: Store01Icon },
    notifications,
    profile,
  ],
  hub_operator: [
    { to: '/hub', label: 'Hub floor', icon: Building03Icon, end: true },
    shipments,
    scan,
    notifications,
    profile,
  ],
  delivery_partner: [
    { to: '/delivery', label: 'My assignments', icon: TruckDeliveryIcon, end: true },
    scan,
    { to: '/delivery/profile', label: 'Partner profile', icon: UserCircleIcon },
    notifications,
  ],
  customer: [
    { to: '/customer', label: 'My shipments', icon: PackageIcon, end: true },
    scan,
    notifications,
    profile,
  ],
}
