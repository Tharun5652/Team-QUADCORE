-- QUADTRACK — 0001 core schema
-- Enums, tables, constraints and indexes for Checkpoint 1 (shipment tracking).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums
create type public.app_role as enum (
  'super_admin', 'admin', 'coordinator', 'seller', 'hub_operator', 'delivery_partner', 'customer'
);

create type public.verification_status as enum (
  'pending', 'under_review', 'approved', 'rejected', 'suspended'
);

-- "Delayed" is tracked as a flag (shipments.is_delayed) so a delay never erases where the
-- shipment actually is in its route. Every other suggested status is a real state.
create type public.shipment_status as enum (
  'pending_approval', 'approved', 'rejected', 'pickup_scheduled', 'picked_up',
  'at_origin_hub', 'dispatched', 'in_transit', 'at_destination_hub',
  'out_for_delivery', 'awaiting_receipt_confirmation', 'delivered', 'cancelled'
);

-- direct:     seller -> customer by one partner (local delivery, no hub)
-- single_hub: seller -> hub -> customer (same-region delivery through one hub)
-- multi_hub:  seller -> origin hub -> destination hub -> customer (interstate)
create type public.route_type as enum ('direct', 'single_hub', 'multi_hub');
create type public.leg_type as enum ('direct', 'pickup', 'linehaul', 'last_mile');
create type public.leg_status as enum ('assigned', 'accepted', 'in_progress', 'completed', 'cancelled');
create type public.shipment_priority as enum ('standard', 'express', 'urgent');
create type public.package_condition as enum ('good', 'damaged', 'missing_items');

-- ---------------------------------------------------------------- people
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null,
  phone text,
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));

-- One role per account. Written only by trusted functions, never by the client.
create table public.user_roles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role public.app_role not null,
  assigned_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
create index user_roles_role_idx on public.user_roles (role);

create table public.sellers (
  id uuid primary key references public.profiles (id) on delete cascade,
  business_name text not null,
  representative_name text not null,
  email text not null,
  phone text not null,
  address text not null,
  city text not null,
  state text not null,
  pin_code text not null check (pin_code ~ '^[1-9][0-9]{5}$'),
  registration_number text,
  gstin text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$'),
  pickup_address text not null,
  pickup_city text not null,
  pickup_state text not null,
  pickup_pin_code text not null check (pickup_pin_code ~ '^[1-9][0-9]{5}$'),
  status public.verification_status not null default 'pending',
  rejection_reason text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sellers_status_idx on public.sellers (status);

create table public.seller_documents (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers (id) on delete cascade,
  doc_type text not null default 'other',
  file_name text not null,
  storage_path text not null unique,
  uploaded_at timestamptz not null default now()
);
create index seller_documents_seller_idx on public.seller_documents (seller_id);

create table public.customers (
  id uuid primary key references public.profiles (id) on delete cascade,
  full_name text not null default '',
  email text not null,
  phone text,
  address text,
  city text,
  state text,
  pin_code text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.delivery_partners (
  id uuid primary key references public.profiles (id) on delete cascade,
  full_name text not null,
  phone text not null,
  vehicle_type text not null check (vehicle_type in ('bike', 'van', 'mini_truck', 'truck', 'container_truck')),
  vehicle_number text,
  service_area text not null,
  service_states text[] not null default '{}',
  status public.verification_status not null default 'pending',
  rejection_reason text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index delivery_partners_status_idx on public.delivery_partners (status);

-- ---------------------------------------------------------------- hubs
create table public.hubs (
  id uuid primary key default gen_random_uuid(),
  hub_code text not null unique check (hub_code ~ '^[A-Z0-9-]{3,20}$'),
  name text not null,
  address text not null,
  city text not null,
  state text not null,
  pin_code text not null check (pin_code ~ '^[1-9][0-9]{5}$'),
  operator_id uuid references public.profiles (id) on delete set null,
  is_active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index hubs_operator_idx on public.hubs (operator_id);

-- ---------------------------------------------------------------- shipments
create sequence public.tracking_seq start 1;

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  tracking_id text not null unique,
  seller_id uuid not null references public.sellers (id),
  customer_id uuid references public.customers (id),
  customer_name text not null,
  customer_email text not null check (customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  customer_phone text not null,
  pickup_address text not null,
  origin_city text not null,
  origin_state text not null,
  origin_pin_code text not null check (origin_pin_code ~ '^[1-9][0-9]{5}$'),
  delivery_address text not null,
  destination_city text not null,
  destination_state text not null,
  destination_pin_code text not null check (destination_pin_code ~ '^[1-9][0-9]{5}$'),
  paper_type text not null,
  paper_size text not null,
  gsm integer not null check (gsm between 30 and 500),
  quantity integer not null check (quantity > 0),
  quantity_unit text not null check (quantity_unit in ('reams', 'sheets')),
  package_count integer not null check (package_count > 0 and package_count <= 1000),
  total_weight_kg numeric(10, 2) not null check (total_weight_kg > 0),
  priority public.shipment_priority not null default 'standard',
  expected_delivery_date date not null,
  handling_instructions text,
  status public.shipment_status not null default 'pending_approval',
  route_type public.route_type,
  origin_hub_id uuid references public.hubs (id),
  destination_hub_id uuid references public.hubs (id),
  current_hub_id uuid references public.hubs (id),
  current_custodian_id uuid references public.profiles (id),
  current_custodian_label text,
  is_delayed boolean not null default false,
  delay_reason text,
  has_open_issue boolean not null default false,
  integrity_flag boolean not null default false,
  last_location_label text,
  last_location_lat double precision,
  last_location_lng double precision,
  last_location_source text check (last_location_source in ('manual', 'browser_geolocation', 'hub_scan')),
  last_location_at timestamptz,
  pickup_scheduled_at timestamptz,
  delivery_scheduled_at timestamptz,
  rejection_reason text,
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  delivered_at timestamptz,
  version integer not null default 1,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hubs_differ check (origin_hub_id is null or destination_hub_id is null or origin_hub_id <> destination_hub_id),
  constraint tracking_format check (tracking_id ~ '^QT-[0-9]{4}-[0-9]{4,}$')
);
create index shipments_seller_idx on public.shipments (seller_id);
create index shipments_customer_idx on public.shipments (customer_id);
create index shipments_customer_email_idx on public.shipments (lower(customer_email));
create index shipments_status_idx on public.shipments (status);
create index shipments_origin_hub_idx on public.shipments (origin_hub_id);
create index shipments_dest_hub_idx on public.shipments (destination_hub_id);
create index shipments_created_idx on public.shipments (created_at desc);

create table public.shipment_packages (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  package_no integer not null check (package_no > 0),
  label text not null,
  unique (shipment_id, package_no)
);

-- Route legs double as the shipment's assignments: one partner per leg.
create table public.shipment_route_legs (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  seq integer not null check (seq between 1 and 3),
  leg_type public.leg_type not null,
  from_hub_id uuid references public.hubs (id),
  to_hub_id uuid references public.hubs (id),
  partner_id uuid references public.delivery_partners (id),
  status public.leg_status not null default 'assigned',
  assigned_by uuid references public.profiles (id),
  assigned_at timestamptz,
  accepted_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  unique (shipment_id, seq),
  unique (shipment_id, leg_type)
);
create index legs_partner_idx on public.shipment_route_legs (partner_id);

-- Append-only journey log.
create table public.tracking_events (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  event_type text not null,
  status_from public.shipment_status,
  status_to public.shipment_status,
  message text not null,
  actor_id uuid references public.profiles (id),
  actor_role public.app_role,
  hub_id uuid references public.hubs (id),
  location_label text,
  lat double precision,
  lng double precision,
  location_source text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index tracking_events_shipment_idx on public.tracking_events (shipment_id, created_at);
create index tracking_events_created_idx on public.tracking_events (created_at desc);

-- QUADTRACK Shipment Passport: every change of custody, append-only.
create table public.custody_handovers (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  tracking_id text not null,
  from_user_id uuid references public.profiles (id),
  from_label text not null,
  to_user_id uuid references public.profiles (id),
  to_label text not null,
  hub_id uuid references public.hubs (id),
  place_label text not null,
  package_count integer not null check (package_count >= 0),
  expected_package_count integer not null,
  condition public.package_condition not null default 'good',
  status_at_handover public.shipment_status not null,
  recorded_by uuid not null references public.profiles (id),
  notes text,
  proof_path text,
  integrity_ok boolean not null default true,
  created_at timestamptz not null default now()
);
create index custody_shipment_idx on public.custody_handovers (shipment_id, created_at);

create table public.delivery_proofs (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  partner_id uuid not null references public.delivery_partners (id),
  receiver_name text not null,
  storage_path text,
  notes text,
  created_at timestamptz not null default now()
);
create index delivery_proofs_shipment_idx on public.delivery_proofs (shipment_id);

-- ---------------------------------------------------------------- notifications
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  shipment_id uuid references public.shipments (id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  shipment_id uuid references public.shipments (id) on delete cascade,
  recipient_email text not null,
  template text not null check (template in ('shipment_approved', 'package_picked_up', 'dispatched', 'delayed', 'out_for_delivery', 'delivered', 'customer_invite')),
  payload jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'sending', 'accepted', 'failed', 'skipped')),
  attempts integer not null default 0,
  last_error text,
  provider_message_id text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index outbox_status_idx on public.notification_outbox (status, created_at);

-- ---------------------------------------------------------------- audit + settings
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id),
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- housekeeping triggers
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger sellers_touch before update on public.sellers for each row execute function public.touch_updated_at();
create trigger shipments_touch before update on public.shipments for each row execute function public.touch_updated_at();

-- Journey records can never be edited or removed; corrections are new events.
create or replace function public.forbid_mutation() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'Records in % are append-only. Add a correction event instead.', tg_table_name
    using errcode = 'P0001';
end $$;

create trigger tracking_events_immutable before update or delete on public.tracking_events
  for each row execute function public.forbid_mutation();
create trigger custody_handovers_immutable before update or delete on public.custody_handovers
  for each row execute function public.forbid_mutation();
create trigger audit_logs_immutable before update or delete on public.audit_logs
  for each row execute function public.forbid_mutation();
