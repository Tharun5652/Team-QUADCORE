import type { Database } from './database'

type Tables = Database['public']['Tables']
type Enums = Database['public']['Enums']

export type AppRole = Enums['app_role']
export type ShipmentStatus = Enums['shipment_status']
export type RouteType = Enums['route_type']
export type LegType = Enums['leg_type']
export type LegStatus = Enums['leg_status']
export type VerificationStatus = Enums['verification_status']
export type PackageCondition = Enums['package_condition']
export type Priority = Enums['shipment_priority']

export type Profile = Tables['profiles']['Row']
export type Seller = Tables['sellers']['Row']
export type SellerDocument = Tables['seller_documents']['Row']
export type Customer = Tables['customers']['Row']
export type DeliveryPartner = Tables['delivery_partners']['Row']
export type Hub = Tables['hubs']['Row']
export type Shipment = Tables['shipments']['Row']
export type RouteLeg = Tables['shipment_route_legs']['Row']
export type TrackingEvent = Tables['tracking_events']['Row']
export type CustodyHandover = Tables['custody_handovers']['Row']
export type DeliveryProof = Tables['delivery_proofs']['Row']
export type AppNotification = Tables['notifications']['Row']
export type OutboxItem = Tables['notification_outbox']['Row']
export type AuditLog = Tables['audit_logs']['Row']
export type AppSetting = Tables['app_settings']['Row']

export type ParticipantLeg = {
  id: string
  seq: number
  leg_type: LegType
  status: LegStatus
  partner_id: string | null
  partner_name: string | null
  partner_phone: string | null
  vehicle_type: string | null
  from_hub: string | null
  from_hub_city: string | null
  to_hub: string | null
  to_hub_city: string | null
  accepted_at: string | null
  started_at: string | null
  completed_at: string | null
}

export type Participants = {
  seller: { business_name: string; city: string; state: string; phone: string; email: string } | null
  legs: ParticipantLeg[]
}

export type ShipmentAction =
  | 'approve' | 'reject' | 'cancel' | 'plan_route' | 'assign_leg'
  | 'accept_leg' | 'pickup' | 'start_transit' | 'transit_update' | 'out_for_delivery' | 'deliver'
  | 'confirm_receipt' | 'hub_receive' | 'hub_dispatch'
  | 'report_delay' | 'clear_delay' | 'report_location' | 'add_note' | 'report_issue' | 'resolve_issue' | 'correction'
