// Thin wrappers over the database functions. Every privileged rule lives in the database;
// these only shape arguments and turn errors into exceptions.
import { supabase } from '@/lib/supabase'
import type { AppRole, Participants, Shipment, ShipmentAction, ShipmentStatus, VerificationStatus } from '@/types/app'
import type { Json } from '@/types/database'

function unwrap<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw res.error
  return res.data as T
}

export const api = {
  async createShipment(payload: Record<string, unknown>) {
    return unwrap(await supabase.rpc('create_shipment', { p: payload as Json })) as Shipment
  },
  async action(shipmentId: string, action: ShipmentAction, payload: Record<string, unknown> = {}, expected?: ShipmentStatus) {
    return unwrap(
      await supabase.rpc('shipment_action', { p_shipment: shipmentId, p_action: action, p: payload as Json, p_expected_status: expected }),
    ) as Shipment
  },
  async findShipment(tracking: string) {
    const { data, error } = await supabase.rpc('find_shipment', { p_tracking: tracking })
    if (error) throw error
    const row = data as unknown as Shipment | null
    return row && row.id ? row : null
  },
  async participants(shipmentId: string) {
    return unwrap(await supabase.rpc('shipment_participants', { p_shipment: shipmentId })) as unknown as Participants | null
  },
  async markRead(ids?: string[]) {
    return unwrap(await supabase.rpc('mark_notifications_read', ids ? { p_ids: ids } : {}))
  },
  async linkMyShipments() {
    return unwrap(await supabase.rpc('link_my_shipments'))
  },
  async updateProfile(fullName: string, phone: string) {
    return unwrap(await supabase.rpc('update_my_profile', { p_full_name: fullName, p_phone: phone }))
  },
  async submitSellerApplication(p: Record<string, unknown>) {
    return unwrap(await supabase.rpc('submit_seller_application', { p: p as Json }))
  },
  async submitPartnerApplication(p: Record<string, unknown>) {
    return unwrap(await supabase.rpc('submit_partner_application', { p: p as Json }))
  },
  async registerSellerDocument(path: string, fileName: string, docType: string) {
    return unwrap(await supabase.rpc('register_seller_document', { p_path: path, p_file_name: fileName, p_doc_type: docType }))
  },
  async reviewSeller(id: string, decision: VerificationStatus, reason?: string) {
    return unwrap(await supabase.rpc('review_seller', { p_seller: id, p_decision: decision, p_reason: reason }))
  },
  async reviewPartner(id: string, decision: VerificationStatus, reason?: string) {
    return unwrap(await supabase.rpc('review_partner', { p_partner: id, p_decision: decision, p_reason: reason }))
  },
  async setRole(userId: string, role: AppRole) {
    return unwrap(await supabase.rpc('set_user_role', { p_user: userId, p_role: role }))
  },
  async setAccountStatus(userId: string, status: 'active' | 'suspended', reason?: string) {
    return unwrap(await supabase.rpc('set_account_status', { p_user: userId, p_status: status, p_reason: reason }))
  },
  async upsertHub(p: Record<string, unknown>) {
    return unwrap(await supabase.rpc('upsert_hub', { p: p as Json }))
  },
  async updateSetting(key: string, value: unknown) {
    return unwrap(await supabase.rpc('update_app_setting', { p_key: key, p_value: value as Json }))
  },
  async userDirectory() {
    return unwrap(await supabase.rpc('admin_user_directory'))
  },
  async signedUrl(bucket: 'seller-documents' | 'delivery-proofs', path: string) {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 300)
    if (error) throw error
    return data.signedUrl
  },
  async upload(bucket: 'seller-documents' | 'delivery-proofs', path: string, file: File) {
    const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type })
    if (error) throw error
    return path
  },
  /** Ask the email function to send queued shipment emails (admins only). */
  async processEmailOutbox() {
    const { data, error } = await supabase.functions.invoke('send-shipment-emails', { body: {} })
    if (error) throw error
    return data as { configured: boolean; processed: number; accepted: number; failed: number; message?: string }
  },
}
