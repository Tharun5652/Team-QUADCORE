-- QUADTRACK — 0005 storage, realtime, grants, settings and demonstration hubs

-- ---------------------------------------------------------------- function grants
-- Start from nothing, then open exactly the functions the app calls.
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.my_role(), public.has_role(public.app_role[]), public.is_admin(), public.is_staff(),
  public.my_hub_ids(), public.can_view_shipment(uuid), public.status_label(public.shipment_status),
  public.app_setting_text(text, text),
  public.link_my_shipments(),
  public.create_shipment(jsonb),
  public.shipment_action(uuid, text, jsonb, public.shipment_status),
  public.find_shipment(text),
  public.shipment_participants(uuid),
  public.mark_notifications_read(uuid[]),
  public.update_my_profile(text, text),
  public.submit_seller_application(jsonb),
  public.register_seller_document(text, text, text),
  public.submit_partner_application(jsonb),
  public.review_seller(uuid, public.verification_status, text),
  public.review_partner(uuid, public.verification_status, text),
  public.set_user_role(uuid, public.app_role),
  public.set_account_status(uuid, text, text),
  public.upsert_hub(jsonb),
  public.update_app_setting(text, jsonb),
  public.admin_user_directory()
to authenticated;

-- Future functions are not callable by default.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- ---------------------------------------------------------------- storage (private buckets)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('seller-documents', 'seller-documents', false, 5242880, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']),
  ('delivery-proofs', 'delivery-proofs', false, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- seller-documents/<seller uuid>/<file>
create policy "sellers upload own documents" on storage.objects for insert to authenticated
  with check (bucket_id = 'seller-documents' and (storage.foldername(name))[1] = auth.uid()::text and public.has_role('seller'));
create policy "sellers and admins read documents" on storage.objects for select to authenticated
  using (bucket_id = 'seller-documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- delivery-proofs/<shipment uuid>/<file>
create policy "assigned partner uploads proof" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'delivery-proofs' and public.has_role('delivery_partner')
    and exists (select 1 from public.shipment_route_legs l
                where l.shipment_id::text = (storage.foldername(name))[1] and l.partner_id = auth.uid()
                  and l.leg_type in ('direct', 'last_mile') and l.status = 'in_progress')
  );
create policy "shipment viewers read proof" on storage.objects for select to authenticated
  using (bucket_id = 'delivery-proofs' and public.can_view_shipment(((storage.foldername(name))[1])::uuid));

-- ---------------------------------------------------------------- realtime
alter publication supabase_realtime add table
  public.shipments, public.tracking_events, public.custody_handovers, public.shipment_route_legs,
  public.notifications, public.sellers, public.delivery_partners;

-- ---------------------------------------------------------------- settings
insert into public.app_settings (key, value, description) values
  ('email_notifications_enabled', 'true', 'Queue transactional shipment emails (sent only when the email provider is configured)'),
  ('tracking_base_url', '"http://localhost:5173/track"', 'Address encoded in QR labels; set to the URL the demo devices can reach'),
  ('allow_public_partner_signup', 'true', 'Show the delivery partner application on the sign-up page'),
  ('maintenance_banner', '""', 'Message shown to every signed-in user (empty for none)')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- demonstration hubs (fictional, labelled)
insert into public.hubs (hub_code, name, address, city, state, pin_code, is_demo) values
  ('DEMO-KA-01', 'Demo Hub · Bengaluru', 'Demo Logistics Park, Plot 1 (demonstration address)', 'Bengaluru', 'Karnataka', '560001', true),
  ('DEMO-TS-01', 'Demo Hub · Hyderabad', 'Demo Logistics Park, Plot 2 (demonstration address)', 'Hyderabad', 'Telangana', '500001', true),
  ('DEMO-TN-01', 'Demo Hub · Chennai', 'Demo Logistics Park, Plot 3 (demonstration address)', 'Chennai', 'Tamil Nadu', '600001', true),
  ('DEMO-MH-01', 'Demo Hub · Mumbai', 'Demo Logistics Park, Plot 4 (demonstration address)', 'Mumbai', 'Maharashtra', '400001', true)
on conflict (hub_code) do nothing;
