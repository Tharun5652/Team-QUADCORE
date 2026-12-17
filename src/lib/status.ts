import type { AppRole, LegType, RouteType, Shipment, ShipmentStatus, VerificationStatus } from '@/types/app'

export const STATUS_LABEL: Record<ShipmentStatus, string> = {
  pending_approval: 'Pending approval',
  approved: 'Approved',
  rejected: 'Rejected',
  pickup_scheduled: 'Pickup scheduled',
  picked_up: 'Picked up',
  at_origin_hub: 'At origin hub',
  dispatched: 'Dispatched',
  in_transit: 'In transit',
  at_destination_hub: 'At destination hub',
  out_for_delivery: 'Out for delivery',
  awaiting_receipt_confirmation: 'Awaiting receipt',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export type Tone = 'neutral' | 'info' | 'live' | 'good' | 'warn' | 'bad'

export const STATUS_TONE: Record<ShipmentStatus, Tone> = {
  pending_approval: 'warn',
  approved: 'info',
  rejected: 'bad',
  pickup_scheduled: 'info',
  picked_up: 'live',
  at_origin_hub: 'live',
  dispatched: 'live',
  in_transit: 'live',
  at_destination_hub: 'live',
  out_for_delivery: 'live',
  awaiting_receipt_confirmation: 'info',
  delivered: 'good',
  cancelled: 'neutral',
}

export const ACTIVE_STATUSES: ShipmentStatus[] = [
  'approved', 'pickup_scheduled', 'picked_up', 'at_origin_hub', 'dispatched', 'in_transit',
  'at_destination_hub', 'out_for_delivery', 'awaiting_receipt_confirmation',
]
export const MOVING_STATUSES: ShipmentStatus[] = ['picked_up', 'at_origin_hub', 'dispatched', 'in_transit', 'at_destination_hub', 'out_for_delivery']
export const CLOSED_STATUSES: ShipmentStatus[] = ['delivered', 'cancelled', 'rejected']

export const ROLE_LABEL: Record<AppRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  coordinator: 'Shipment Coordinator',
  seller: 'Seller',
  hub_operator: 'Hub Operator',
  delivery_partner: 'Delivery Partner',
  customer: 'Customer',
}

export const ROLE_HOME: Record<AppRole, string> = {
  super_admin: '/super',
  admin: '/admin',
  coordinator: '/coordinator',
  seller: '/seller',
  hub_operator: '/hub',
  delivery_partner: '/delivery',
  customer: '/customer',
}

export const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  pending: 'Pending verification',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
}
export const VERIFICATION_TONE: Record<VerificationStatus, Tone> = {
  pending: 'warn', under_review: 'info', approved: 'good', rejected: 'bad', suspended: 'bad',
}

export const ROUTE_LABEL: Record<RouteType, string> = {
  direct: 'Direct (local, no hub)',
  single_hub: 'Through one hub',
  multi_hub: 'Interstate (two hubs)',
}

export const LEG_LABEL: Record<LegType, string> = {
  direct: 'Direct delivery',
  pickup: 'Pickup',
  linehaul: 'Interstate transport',
  last_mile: 'Last-mile delivery',
}

/** Stations of the journey rail for this shipment's route, and how far along it is. */
export type Station = { key: string; label: string; sub?: string }

export function journeyStations(s: Pick<Shipment, 'route_type' | 'origin_city' | 'destination_city'>, hubNames: { origin?: string; destination?: string }): Station[] {
  const seller: Station = { key: 'seller', label: 'Seller', sub: s.origin_city }
  const customer: Station = { key: 'customer', label: 'Customer', sub: s.destination_city }
  if (s.route_type === 'single_hub') return [seller, { key: 'origin_hub', label: 'Hub', sub: hubNames.origin }, customer]
  if (s.route_type === 'multi_hub')
    return [seller, { key: 'origin_hub', label: 'Origin hub', sub: hubNames.origin }, { key: 'destination_hub', label: 'Destination hub', sub: hubNames.destination }, customer]
  return [seller, customer]
}

/**
 * Position on the rail as a number of segments travelled: an integer means "at that station",
 * a half means "between the two". -1 means the journey has not started (or was stopped).
 */
export function journeyPosition(s: Pick<Shipment, 'status' | 'route_type'>): number {
  const rt = s.route_type ?? 'direct'
  switch (s.status) {
    case 'pending_approval': case 'approved': case 'pickup_scheduled': return 0
    case 'rejected': case 'cancelled': return -1
    case 'picked_up': return 0.5
    case 'at_origin_hub': return 1
    case 'dispatched': case 'in_transit': return 1.5
    case 'at_destination_hub': return 2
    case 'out_for_delivery': return rt === 'direct' ? 0.5 : rt === 'single_hub' ? 1.5 : 2.5
    case 'awaiting_receipt_confirmation': case 'delivered': return rt === 'direct' ? 1 : rt === 'single_hub' ? 2 : 3
  }
}

export function isOverdue(s: Pick<Shipment, 'status' | 'expected_delivery_date' | 'delivered_at'>) {
  const due = new Date(s.expected_delivery_date + 'T23:59:59')
  if (s.status === 'delivered') return s.delivered_at ? new Date(s.delivered_at) > due : false
  if (CLOSED_STATUSES.includes(s.status)) return false
  return new Date() > due
}
