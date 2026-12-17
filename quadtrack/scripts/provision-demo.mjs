#!/usr/bin/env node
// QUADTRACK — development-only provisioning of demonstration accounts and sample shipments.
//
// Run on your own machine, never in the browser:
//   SUPABASE_URL=https://<ref>.supabase.co \
//   SUPABASE_SERVICE_ROLE_KEY=<service role key from Project Settings > API> \
//   DEMO_PASSWORD='<a strong password you choose and share privately with the team>' \
//   node scripts/provision-demo.mjs
//
// What it does (idempotent; safe to run twice):
//   1. Creates confirmed accounts @quadtrack.example for every role (plus a second hub operator
//      and two more drivers, so an interstate journey can be shown end to end).
//   2. Makes superadmin@ the Super Admin through the server-only bootstrap function.
//   3. Signs in AS each person and performs the setup through the same database functions the
//      app uses: roles, hub operators, seller and partner approval, then three sample shipments.
//   4. Marks every record it created as a demonstration record.
// The service role key is used only here, from your terminal. It is never part of the web app.
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const password = process.env.DEMO_PASSWORD
const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY

function fail(msg) {
  console.error(`\n✗ ${msg}\n`)
  process.exit(1)
}
if (!url || !serviceKey) fail('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (from Supabase > Project Settings > API).')
if (!anonKey) fail('Set SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY (the public key the app uses).')
if (!password || password.length < 12 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password))
  fail('Set DEMO_PASSWORD to a strong password: 12+ characters with upper case, lower case and a digit.')
if (/supabase\.co/.test(url) && process.env.CONFIRM_PROJECT !== url.split('//')[1].split('.')[0])
  fail(`This writes demo data to ${url}. Re-run with CONFIRM_PROJECT=${url.split('//')[1].split('.')[0]} to confirm.`)

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

const PEOPLE = [
  { key: 'super', email: 'superadmin@quadtrack.example', name: 'Demo Super Admin' },
  { key: 'admin', email: 'admin@quadtrack.example', name: 'Demo Admin' },
  { key: 'coord', email: 'coordinator@quadtrack.example', name: 'Demo Coordinator' },
  { key: 'seller', email: 'seller@quadtrack.example', name: 'Demo Seller', meta: {
    requested_role: 'seller', phone: '9800000101', business_name: 'Sharada Paper Mills (Demo)', representative_name: 'Demo Seller',
    address: '12 Demo Mill Road', city: 'Bengaluru', state: 'Karnataka', pin_code: '560058', gstin: '29ABCDE1234F1Z5', registration_number: 'DEMO-REG-001' } },
  { key: 'hub', email: 'hub@quadtrack.example', name: 'Demo Hub Operator (Bengaluru)' },
  { key: 'hub2', email: 'hub2@quadtrack.example', name: 'Demo Hub Operator (Hyderabad)' },
  { key: 'driver', email: 'driver@quadtrack.example', name: 'Demo Driver (pickup)', meta: { requested_role: 'delivery_partner', phone: '9800000201', vehicle_type: 'van', service_area: 'Bengaluru city' } },
  { key: 'driver2', email: 'driver2@quadtrack.example', name: 'Demo Driver (interstate)', meta: { requested_role: 'delivery_partner', phone: '9800000202', vehicle_type: 'truck', service_area: 'Bengaluru–Hyderabad corridor' } },
  { key: 'driver3', email: 'driver3@quadtrack.example', name: 'Demo Driver (last mile)', meta: { requested_role: 'delivery_partner', phone: '9800000203', vehicle_type: 'bike', service_area: 'Hyderabad city' } },
  { key: 'customer', email: 'customer@quadtrack.example', name: 'Demo Customer (Meera Press)' },
]

const ids = {}
const step = (m) => console.log(`• ${m}`)

// 1 — accounts
const { data: existing } = await admin.auth.admin.listUsers({ perPage: 1000 })
for (const p of PEOPLE) {
  const found = existing?.users.find((u) => u.email === p.email)
  if (found) {
    ids[p.key] = found.id
    await admin.auth.admin.updateUserById(found.id, { password })
    continue
  }
  const { data, error } = await admin.auth.admin.createUser({
    email: p.email, password, email_confirm: true, user_metadata: { full_name: p.name, ...(p.meta ?? {}) },
  })
  if (error) fail(`Could not create ${p.email}: ${error.message}`)
  ids[p.key] = data.user.id
}
step(`${PEOPLE.length} accounts ready (email confirmed)`)

// 2 — super admin, server side only
{
  const { error } = await admin.rpc('bootstrap_super_admin', { p_email: 'superadmin@quadtrack.example' })
  if (error) fail(`bootstrap_super_admin failed: ${error.message}`)
  step('superadmin@quadtrack.example is Super Admin')
}

// helper: a client signed in as one of the demo people
async function as(key) {
  const c = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const p = PEOPLE.find((x) => x.key === key)
  const { error } = await c.auth.signInWithPassword({ email: p.email, password })
  if (error) fail(`Sign-in as ${p.email} failed: ${error.message}`)
  return c
}
async function rpc(c, fn, args, okIf) {
  const { data, error } = await c.rpc(fn, args)
  if (error && !(okIf && okIf(error))) fail(`${fn} failed: ${error.message}`)
  return data
}
const already = (e) => /already|cannot be edited|not expected now|Only pending|no assignment waiting/i.test(e.message)

// 3 — roles and approvals, through the app's own functions
const sup = await as('super')
await rpc(sup, 'set_user_role', { p_user: ids.admin, p_role: 'admin' })
const adm = await as('admin')
await rpc(adm, 'set_user_role', { p_user: ids.coord, p_role: 'coordinator' })
await rpc(adm, 'set_user_role', { p_user: ids.hub, p_role: 'hub_operator' })
await rpc(adm, 'set_user_role', { p_user: ids.hub2, p_role: 'hub_operator' })
step('Admin, coordinator and two hub operators assigned')

const { data: hubs } = await adm.from('hubs').select('*')
const hubBy = (code) => hubs.find((h) => h.hub_code === code)
for (const [code, op] of [['DEMO-KA-01', ids.hub], ['DEMO-TS-01', ids.hub2]]) {
  const h = hubBy(code)
  await rpc(adm, 'upsert_hub', { p: { ...h, operator_id: op } })
}
step('Hub operators assigned to Demo Hub · Bengaluru and Demo Hub · Hyderabad')

await rpc(adm, 'review_seller', { p_seller: ids.seller, p_decision: 'approved' })
for (const d of ['driver', 'driver2', 'driver3']) await rpc(adm, 'review_partner', { p_partner: ids[d], p_decision: 'approved' })
step('Seller and three delivery partners approved')

// 4 — sample shipments (only if the demo seller has none yet)
const seller = await as('seller')
const { count } = await seller.from('shipments').select('id', { count: 'exact', head: true })
if (!count) {
  const due = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10)
  const base = { customer_name: 'Meera Press Pvt Ltd (Demo)', customer_email: 'customer@quadtrack.example', customer_phone: '9800000301', paper_type: 'Copier paper', paper_size: 'A4', gsm: 75, quantity_unit: 'reams', priority: 'standard' }
  const interstate = await rpc(seller, 'create_shipment', { p: { ...base, delivery_address: '42 Demo Press Street', destination_city: 'Hyderabad', destination_state: 'Telangana', destination_pin_code: '500032', quantity: 200, package_count: 10, total_weight_kg: 520, priority: 'express', expected_delivery_date: due(4), handling_instructions: 'Keep dry. Stack at most 6 cartons high.' } })
  const local = await rpc(seller, 'create_shipment', { p: { ...base, delivery_address: '7 Demo Print Lane', destination_city: 'Bengaluru', destination_state: 'Karnataka', destination_pin_code: '560034', paper_type: 'Bond paper', quantity: 40, package_count: 2, total_weight_kg: 105, expected_delivery_date: due(2) } })
  const pending = await rpc(seller, 'create_shipment', { p: { ...base, delivery_address: '3 Demo Avenue', destination_city: 'Chennai', destination_state: 'Tamil Nadu', destination_pin_code: '600017', paper_type: 'Cardstock', paper_size: 'A3', gsm: 250, quantity: 5000, quantity_unit: 'sheets', package_count: 4, total_weight_kg: 160, expected_delivery_date: due(6) } })

  const coord = await as('coord')
  const KA = hubBy('DEMO-KA-01').id
  const TS = hubBy('DEMO-TS-01').id
  await rpc(coord, 'shipment_action', { p_shipment: interstate.id, p_action: 'approve', p: {} })
  await rpc(coord, 'shipment_action', { p_shipment: interstate.id, p_action: 'plan_route', p: { route_type: 'multi_hub', origin_hub_id: KA, destination_hub_id: TS, pickup_partner_id: ids.driver, linehaul_partner_id: ids.driver2, last_mile_partner_id: ids.driver3, pickup_scheduled_at: new Date(Date.now() + 2 * 36e5).toISOString() } })
  await rpc(coord, 'shipment_action', { p_shipment: local.id, p_action: 'approve', p: {} })
  await rpc(coord, 'shipment_action', { p_shipment: local.id, p_action: 'plan_route', p: { route_type: 'direct', pickup_partner_id: ids.driver } })

  // Move the interstate shipment to "in transit" so the live journey is visible.
  const d1 = await as('driver')
  await rpc(d1, 'shipment_action', { p_shipment: interstate.id, p_action: 'accept_leg', p: {} })
  await rpc(d1, 'shipment_action', { p_shipment: interstate.id, p_action: 'pickup', p: { package_count: 10, condition: 'good' } })
  const h1 = await as('hub')
  await rpc(h1, 'shipment_action', { p_shipment: interstate.id, p_action: 'hub_receive', p: { package_count: 10, condition: 'good' } })
  const d2 = await as('driver2')
  await rpc(d2, 'shipment_action', { p_shipment: interstate.id, p_action: 'accept_leg', p: {} })
  await rpc(h1, 'shipment_action', { p_shipment: interstate.id, p_action: 'hub_dispatch', p: { package_count: 10, condition: 'good' } })
  await rpc(d2, 'shipment_action', { p_shipment: interstate.id, p_action: 'start_transit', p: {} })
  step(`Sample shipments: ${interstate.tracking_id} (in transit, interstate), ${local.tracking_id} (pickup scheduled, local), ${pending.tracking_id} (pending approval)`)
} else {
  step('Demo seller already has shipments; sample shipments skipped')
}

// 5 — label everything demo
const all = Object.values(ids)
await admin.from('profiles').update({ is_demo: true }).in('id', all)
await admin.from('sellers').update({ is_demo: true }).in('id', all)
await admin.from('customers').update({ is_demo: true }).in('id', all)
await admin.from('delivery_partners').update({ is_demo: true }).in('id', all)
await admin.from('shipments').update({ is_demo: true }).eq('seller_id', ids.seller)
step('All demo records labelled')

console.log('\n✓ Done. Sign in at your app with any of these and the password you set in DEMO_PASSWORD:')
for (const p of PEOPLE) console.log(`   ${p.email.padEnd(32)} ${p.name}`)
console.log('\nDelete the demo accounts before any real use (Supabase > Authentication > Users).\n')
