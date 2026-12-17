-- QUADTRACK — 0003 row level security
-- Reads are filtered by ownership, assignment and hub responsibility.
-- Writes to operational tables go only through the security-definer functions in 0004,
-- so there are deliberately no INSERT/UPDATE/DELETE policies on them.

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.sellers enable row level security;
alter table public.seller_documents enable row level security;
alter table public.customers enable row level security;
alter table public.delivery_partners enable row level security;
alter table public.hubs enable row level security;
alter table public.shipments enable row level security;
alter table public.shipment_packages enable row level security;
alter table public.shipment_route_legs enable row level security;
alter table public.tracking_events enable row level security;
alter table public.custody_handovers enable row level security;
alter table public.delivery_proofs enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_outbox enable row level security;
alter table public.audit_logs enable row level security;
alter table public.app_settings enable row level security;

-- profiles / roles
create policy "own profile" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());
create policy "own role" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_staff());

-- sellers: the seller, staff, and customers / partners / hubs on one of the seller's shipments
create policy "seller visibility" on public.sellers for select to authenticated
  using (
    id = auth.uid()
    or public.is_staff()
    or exists (select 1 from public.shipments s where s.seller_id = sellers.id and public.can_view_shipment(s.id))
  );

create policy "seller documents visibility" on public.seller_documents for select to authenticated
  using (seller_id = auth.uid() or public.is_admin());

create policy "customer visibility" on public.customers for select to authenticated
  using (id = auth.uid() or public.is_staff());

create policy "partner visibility" on public.delivery_partners for select to authenticated
  using (id = auth.uid() or public.is_staff());

-- hubs are reference data for every signed-in user
create policy "hubs readable" on public.hubs for select to authenticated using (true);

-- shipments and everything that hangs off them
create policy "shipment visibility" on public.shipments for select to authenticated
  using (public.can_view_shipment(id));
create policy "packages visibility" on public.shipment_packages for select to authenticated
  using (public.can_view_shipment(shipment_id));
create policy "legs visibility" on public.shipment_route_legs for select to authenticated
  using (public.can_view_shipment(shipment_id));
create policy "events visibility" on public.tracking_events for select to authenticated
  using (public.can_view_shipment(shipment_id));
create policy "custody visibility" on public.custody_handovers for select to authenticated
  using (public.can_view_shipment(shipment_id));
create policy "proof visibility" on public.delivery_proofs for select to authenticated
  using (public.can_view_shipment(shipment_id));

-- notifications: only your own
create policy "own notifications" on public.notifications for select to authenticated
  using (user_id = auth.uid());

-- email outbox and audit: administrators
create policy "outbox admin" on public.notification_outbox for select to authenticated
  using (public.is_admin());
create policy "audit admin" on public.audit_logs for select to authenticated
  using (public.is_admin());

create policy "settings readable" on public.app_settings for select to authenticated using (true);

-- Nothing here is for anonymous visitors.
revoke all on all tables in schema public from anon;
