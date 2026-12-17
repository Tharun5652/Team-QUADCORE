-- QUADTRACK — 0004 workflow
-- Every write the app makes goes through these functions. Each runs in one transaction,
-- checks the caller's role, assignment and the shipment's current stage, then updates the
-- shipment, appends tracking / custody events and creates notifications together.

-- ================================================================ labels
create or replace function public.status_label(s public.shipment_status) returns text
language sql immutable set search_path = public as $$
  select case s
    when 'pending_approval' then 'Pending approval'
    when 'approved' then 'Approved'
    when 'rejected' then 'Rejected'
    when 'pickup_scheduled' then 'Pickup scheduled'
    when 'picked_up' then 'Picked up'
    when 'at_origin_hub' then 'At origin hub'
    when 'dispatched' then 'Dispatched'
    when 'in_transit' then 'In transit'
    when 'at_destination_hub' then 'At destination hub'
    when 'out_for_delivery' then 'Out for delivery'
    when 'awaiting_receipt_confirmation' then 'Awaiting receipt confirmation'
    when 'delivered' then 'Delivered'
    when 'cancelled' then 'Cancelled'
  end
$$;

create or replace function public.app_setting_text(p_key text, p_default text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select value #>> '{}' from public.app_settings where key = p_key), p_default)
$$;

-- Queue a transactional email. The event key makes a repeat of the same event a no-op.
create or replace function public.queue_email(p_shipment public.shipments, p_template text, p_recipient text, p_extra jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_recipient is null or p_recipient = '' then return; end if;
  if public.app_setting_text('email_notifications_enabled', 'true') <> 'true' then return; end if;
  insert into public.notification_outbox (event_key, shipment_id, recipient_email, template, payload)
  values (
    p_shipment.id::text || ':' || p_template || ':' || lower(p_recipient) || coalesce(':' || (p_extra ->> 'event_id'), ''),
    p_shipment.id, lower(p_recipient), p_template,
    jsonb_build_object(
      'tracking_id', p_shipment.tracking_id,
      'status', public.status_label(p_shipment.status),
      'origin', p_shipment.origin_city || ', ' || p_shipment.origin_state,
      'destination', p_shipment.destination_city || ', ' || p_shipment.destination_state,
      'paper', p_shipment.paper_type || ' ' || p_shipment.paper_size || ' ' || p_shipment.gsm || ' GSM',
      'expected_delivery_date', p_shipment.expected_delivery_date,
      'customer_name', p_shipment.customer_name
    ) || coalesce(p_extra, '{}'))
  on conflict (event_key) do nothing;
end $$;

-- Tell the seller and the customer (if linked) about a change, in-app and by email.
create or replace function public.notify_parties(p_shipment public.shipments, p_type text, p_title text, p_body text, p_email_template text default null, p_event_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_seller_email text;
begin
  perform public.notify_user(p_shipment.seller_id, p_shipment.id, p_type, p_title, p_body, '/shipments/' || p_shipment.tracking_id);
  perform public.notify_user(p_shipment.customer_id, p_shipment.id, p_type, p_title, p_body, '/shipments/' || p_shipment.tracking_id);
  if p_email_template is not null then
    select email into v_seller_email from public.sellers where id = p_shipment.seller_id;
    perform public.queue_email(p_shipment, p_email_template, p_shipment.customer_email, jsonb_build_object('audience', 'customer', 'event_id', p_event_id));
    perform public.queue_email(p_shipment, p_email_template, v_seller_email, jsonb_build_object('audience', 'seller', 'event_id', p_event_id));
  end if;
end $$;

-- ================================================================ shipments: create
create or replace function public.create_shipment(p jsonb) returns public.shipments
language plpgsql security definer set search_path = public as $$
declare
  v_seller public.sellers;
  v_ship public.shipments;
  v_customer uuid;
  v_tracking text;
  v_ev uuid;
begin
  if not public.has_role('seller') then
    raise exception 'Only sellers can create shipment requests' using errcode = '42501';
  end if;
  select * into v_seller from public.sellers where id = auth.uid();
  if v_seller.id is null or v_seller.status <> 'approved' then
    raise exception 'Your seller account must be approved before you can create shipments' using errcode = '42501';
  end if;
  if (p ->> 'expected_delivery_date')::date < current_date then
    raise exception 'Expected delivery date cannot be in the past';
  end if;

  -- Link straight away only to a customer account whose email is already verified.
  select u.id into v_customer
  from auth.users u join public.user_roles ur on ur.user_id = u.id and ur.role = 'customer'
  where lower(u.email) = lower(trim(p ->> 'customer_email')) and u.email_confirmed_at is not null
  limit 1;

  v_tracking := 'QT-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('public.tracking_seq')::text, 4, '0');

  insert into public.shipments (
    tracking_id, seller_id, customer_id, customer_name, customer_email, customer_phone,
    pickup_address, origin_city, origin_state, origin_pin_code,
    delivery_address, destination_city, destination_state, destination_pin_code,
    paper_type, paper_size, gsm, quantity, quantity_unit, package_count, total_weight_kg,
    priority, expected_delivery_date, handling_instructions,
    current_custodian_id, current_custodian_label)
  values (
    v_tracking, v_seller.id, v_customer, trim(p ->> 'customer_name'), lower(trim(p ->> 'customer_email')), trim(p ->> 'customer_phone'),
    coalesce(nullif(trim(p ->> 'pickup_address'), ''), v_seller.pickup_address),
    coalesce(nullif(trim(p ->> 'origin_city'), ''), v_seller.pickup_city),
    coalesce(nullif(trim(p ->> 'origin_state'), ''), v_seller.pickup_state),
    coalesce(nullif(trim(p ->> 'origin_pin_code'), ''), v_seller.pickup_pin_code),
    trim(p ->> 'delivery_address'), trim(p ->> 'destination_city'), trim(p ->> 'destination_state'), trim(p ->> 'destination_pin_code'),
    trim(p ->> 'paper_type'), trim(p ->> 'paper_size'), (p ->> 'gsm')::int, (p ->> 'quantity')::int, p ->> 'quantity_unit',
    (p ->> 'package_count')::int, (p ->> 'total_weight_kg')::numeric,
    coalesce(p ->> 'priority', 'standard')::public.shipment_priority, (p ->> 'expected_delivery_date')::date,
    nullif(trim(p ->> 'handling_instructions'), ''),
    v_seller.id, v_seller.business_name)
  returning * into v_ship;

  insert into public.shipment_packages (shipment_id, package_no, label)
  select v_ship.id, g, v_ship.tracking_id || '-P' || lpad(g::text, 2, '0')
  from generate_series(1, v_ship.package_count) g;

  insert into public.tracking_events (shipment_id, event_type, status_to, message, actor_id, actor_role)
  values (v_ship.id, 'created', 'pending_approval', 'Shipment request created by ' || v_seller.business_name, auth.uid(), 'seller')
  returning id into v_ev;

  perform public.notify_role('coordinator', v_ship.id, 'shipment_request', 'New shipment request ' || v_ship.tracking_id,
    v_seller.business_name || ' → ' || v_ship.destination_city || ' · ' || v_ship.package_count || ' packages', '/shipments/' || v_ship.tracking_id);
  perform public.notify_user(v_customer, v_ship.id, 'incoming_shipment', 'Incoming shipment ' || v_ship.tracking_id,
    v_seller.business_name || ' created a paper shipment for you', '/shipments/' || v_ship.tracking_id);

  if v_customer is null then
    perform public.queue_email(v_ship, 'customer_invite', v_ship.customer_email, jsonb_build_object('audience', 'customer', 'seller', v_seller.business_name));
  end if;
  return v_ship;
end $$;

-- ================================================================ the state machine
create or replace function public.shipment_action(p_shipment uuid, p_action text, p jsonb default '{}', p_expected_status public.shipment_status default null)
returns public.shipments
language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := public.my_role();
  v_uid uuid := auth.uid();
  s public.shipments;
  v_from public.shipment_status;
  v_to public.shipment_status;
  v_leg public.shipment_route_legs;
  v_hub public.hubs;
  v_name text;
  v_msg text;
  v_ev uuid;
  v_count int;
  v_cond public.package_condition;
  v_ok boolean;
  v_partner public.delivery_partners;
begin
  if v_role is null then
    raise exception 'Not signed in, or account suspended' using errcode = '42501';
  end if;

  select * into s from public.shipments where id = p_shipment for update;
  if s.id is null or not public.can_view_shipment(p_shipment) then
    raise exception 'Shipment not found' using errcode = 'P0002';
  end if;

  -- Optimistic concurrency: a second scan of the same step is refused, not repeated.
  if p_expected_status is not null and s.status <> p_expected_status then
    raise exception 'This step was already recorded: the shipment is now "%"', public.status_label(s.status) using errcode = 'P0001';
  end if;

  v_from := s.status;
  v_to := s.status;
  select full_name into v_name from public.profiles where id = v_uid;
  v_count := coalesce((p ->> 'package_count')::int, s.package_count);
  v_cond := coalesce(p ->> 'condition', 'good')::public.package_condition;
  v_ok := v_count = s.package_count and v_cond = 'good';

  case p_action

  -- ---------------------------------------------------------- coordinator decisions
  when 'approve' then
    if v_role not in ('coordinator', 'admin', 'super_admin') then raise exception 'Only coordinators can approve shipments' using errcode = '42501'; end if;
    if s.status <> 'pending_approval' then raise exception 'Only pending requests can be approved'; end if;
    v_to := 'approved';
    update public.shipments set status = v_to, approved_by = v_uid, approved_at = now(), version = version + 1 where id = s.id returning * into s;
    v_msg := 'Shipment approved by ' || v_name || '. QR label is now available.';
    insert into public.tracking_events (shipment_id, event_type, status_from, status_to, message, actor_id, actor_role)
      values (s.id, 'status_change', v_from, v_to, v_msg, v_uid, v_role) returning id into v_ev;
    perform public.notify_parties(s, 'shipment_approved', s.tracking_id || ' approved', 'Your shipment request was accepted. The shipping label is ready.', 'shipment_approved', v_ev);

  when 'reject' then
    if v_role not in ('coordinator', 'admin', 'super_admin') then raise exception 'Only coordinators can reject shipments' using errcode = '42501'; end if;
    if s.status <> 'pending_approval' then raise exception 'Only pending requests can be rejected'; end if;
    if coalesce(trim(p ->> 'reason'), '') = '' then raise exception 'A rejection reason is required'; end if;
    v_to := 'rejected';
    update public.shipments set status = v_to, rejection_reason = trim(p ->> 'reason'), version = version + 1 where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, status_from, status_to, message, actor_id, actor_role)
      values (s.id, 'status_change', v_from, v_to, 'Request rejected: ' || s.rejection_reason, v_uid, v_role) returning id into v_ev;
    perform public.notify_user(s.seller_id, s.id, 'shipment_rejected', s.tracking_id || ' rejected', s.rejection_reason, '/shipments/' || s.tracking_id);

  when 'cancel' then
    if not (v_role in ('coordinator', 'admin', 'super_admin') or (v_role = 'seller' and s.seller_id = v_uid and s.status = 'pending_approval')) then
      raise exception 'You cannot cancel this shipment' using errcode = '42501';
    end if;
    if s.status not in ('pending_approval', 'approved', 'pickup_scheduled') then raise exception 'Shipments can only be cancelled before pickup'; end if;
    v_to := 'cancelled';
    update public.shipments set status = v_to, version = version + 1 where id = s.id returning * into s;
    update public.shipment_route_legs set status = 'cancelled' where shipment_id = s.id and status <> 'completed';
    insert into public.tracking_events (shipment_id, event_type, status_from, status_to, message, actor_id, actor_role)
      values (s.id, 'status_change', v_from, v_to, 'Shipment cancelled' || coalesce(': ' || nullif(trim(p ->> 'reason'), ''), ''), v_uid, v_role);
    perform public.notify_parties(s, 'shipment_cancelled', s.tracking_id || ' cancelled', 'This shipment was cancelled.');

  -- ---------------------------------------------------------- planning
  when 'plan_route' then
    if v_role not in ('coordinator', 'admin', 'super_admin') then raise exception 'Only coordinators can plan routes' using errcode = '42501'; end if;
    if s.status not in ('approved', 'pickup_scheduled') then raise exception 'Routes can be planned only after approval and before pickup'; end if;
    declare
      v_rt public.route_type := (p ->> 'route_type')::public.route_type;
      v_oh uuid := nullif(p ->> 'origin_hub_id', '')::uuid;
      v_dh uuid := nullif(p ->> 'destination_hub_id', '')::uuid;
      v_pp uuid := nullif(p ->> 'pickup_partner_id', '')::uuid;
      v_lp uuid := nullif(p ->> 'linehaul_partner_id', '')::uuid;
      v_mp uuid := nullif(p ->> 'last_mile_partner_id', '')::uuid;
      v_pid uuid;
    begin
      if v_rt is null then raise exception 'Choose a route type'; end if;
      if v_pp is null then raise exception 'Assign a pickup partner'; end if;
      if v_rt = 'direct' then
        v_oh := null; v_dh := null; v_lp := null; v_mp := null;
      elsif v_rt = 'single_hub' then
        if v_oh is null then raise exception 'Choose the hub'; end if;
        v_dh := null; v_lp := null;
      else
        if v_oh is null or v_dh is null then raise exception 'Choose origin and destination hubs'; end if;
        if v_oh = v_dh then raise exception 'Origin and destination hubs must differ'; end if;
      end if;
      if (v_oh is not null and not exists (select 1 from public.hubs where id = v_oh and is_active))
         or (v_dh is not null and not exists (select 1 from public.hubs where id = v_dh and is_active)) then
        raise exception 'Selected hub is not active';
      end if;
      foreach v_pid in array array_remove(array[v_pp, v_lp, v_mp], null) loop
        if not exists (select 1 from public.delivery_partners dp join public.profiles pr on pr.id = dp.id
                       where dp.id = v_pid and dp.status = 'approved' and pr.account_status = 'active') then
          raise exception 'Delivery partner is not approved or is suspended';
        end if;
      end loop;

      delete from public.shipment_route_legs where shipment_id = s.id;
      if v_rt = 'direct' then
        insert into public.shipment_route_legs (shipment_id, seq, leg_type, partner_id, assigned_by, assigned_at)
          values (s.id, 1, 'direct', v_pp, v_uid, now());
      elsif v_rt = 'single_hub' then
        insert into public.shipment_route_legs (shipment_id, seq, leg_type, to_hub_id, partner_id, assigned_by, assigned_at)
          values (s.id, 1, 'pickup', v_oh, v_pp, v_uid, now());
        insert into public.shipment_route_legs (shipment_id, seq, leg_type, from_hub_id, partner_id, assigned_by, assigned_at)
          values (s.id, 2, 'last_mile', v_oh, v_mp, v_uid, case when v_mp is not null then now() end);
      else
        insert into public.shipment_route_legs (shipment_id, seq, leg_type, to_hub_id, partner_id, assigned_by, assigned_at)
          values (s.id, 1, 'pickup', v_oh, v_pp, v_uid, now());
        insert into public.shipment_route_legs (shipment_id, seq, leg_type, from_hub_id, to_hub_id, partner_id, assigned_by, assigned_at)
          values (s.id, 2, 'linehaul', v_oh, v_dh, v_lp, v_uid, case when v_lp is not null then now() end);
        insert into public.shipment_route_legs (shipment_id, seq, leg_type, from_hub_id, partner_id, assigned_by, assigned_at)
          values (s.id, 3, 'last_mile', v_dh, v_mp, v_uid, case when v_mp is not null then now() end);
      end if;

      v_to := 'pickup_scheduled';
      update public.shipments set status = v_to, route_type = v_rt, origin_hub_id = v_oh, destination_hub_id = v_dh,
        pickup_scheduled_at = nullif(p ->> 'pickup_scheduled_at', '')::timestamptz,
        delivery_scheduled_at = nullif(p ->> 'delivery_scheduled_at', '')::timestamptz,
        version = version + 1
      where id = s.id returning * into s;

      v_msg := 'Route planned (' || replace(v_rt::text, '_', ' ') || ')' ||
        coalesce('. Pickup scheduled for ' || to_char(s.pickup_scheduled_at at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI') || ' IST', '');
      insert into public.tracking_events (shipment_id, event_type, status_from, status_to, message, actor_id, actor_role, metadata)
        values (s.id, 'route_planned', v_from, v_to, v_msg, v_uid, v_role, p) returning id into v_ev;

      foreach v_pid in array array_remove(array[v_pp, v_lp, v_mp], null) loop
        perform public.notify_user(v_pid, s.id, 'assignment', 'New assignment ' || s.tracking_id,
          s.origin_city || ' → ' || s.destination_city || ' · ' || s.package_count || ' packages', '/shipments/' || s.tracking_id);
      end loop;
      perform public.notify_user(h.operator_id, s.id, 'incoming_to_hub', 'Incoming to ' || h.name, s.tracking_id || ' is routed through your hub', '/shipments/' || s.tracking_id)
        from public.hubs h where h.id in (v_oh, v_dh);
      perform public.notify_parties(s, 'pickup_scheduled', 'Pickup scheduled for ' || s.tracking_id, v_msg);
    end;

  when 'assign_leg' then
    if v_role not in ('coordinator', 'admin', 'super_admin') then raise exception 'Only coordinators can assign partners' using errcode = '42501'; end if;
    select * into v_leg from public.shipment_route_legs
      where shipment_id = s.id and leg_type = (p ->> 'leg_type')::public.leg_type for update;
    if v_leg.id is null then raise exception 'This shipment has no % leg', p ->> 'leg_type'; end if;
    if v_leg.status not in ('assigned', 'accepted') then raise exception 'This leg has already started'; end if;
    if not exists (select 1 from public.delivery_partners dp join public.profiles pr on pr.id = dp.id
                   where dp.id = (p ->> 'partner_id')::uuid and dp.status = 'approved' and pr.account_status = 'active') then
      raise exception 'Delivery partner is not approved or is suspended';
    end if;
    update public.shipment_route_legs set partner_id = (p ->> 'partner_id')::uuid, status = 'assigned', accepted_at = null,
      assigned_by = v_uid, assigned_at = now() where id = v_leg.id;
    select full_name into v_name from public.delivery_partners where id = (p ->> 'partner_id')::uuid;
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role, metadata)
      values (s.id, 'partner_assigned', replace(v_leg.leg_type::text, '_', '-') || ' partner assigned: ' || v_name, v_uid, v_role, p);
    perform public.notify_user((p ->> 'partner_id')::uuid, s.id, 'assignment', 'New assignment ' || s.tracking_id,
      replace(v_leg.leg_type::text, '_', '-') || ' leg · ' || s.origin_city || ' → ' || s.destination_city, '/shipments/' || s.tracking_id);
    perform public.notify_parties(s, 'partner_assigned', 'Delivery partner assigned', s.tracking_id || ': ' || replace(v_leg.leg_type::text, '_', '-') || ' partner assigned');

  -- ---------------------------------------------------------- partner actions
  when 'accept_leg' then
    select * into v_leg from public.shipment_route_legs where shipment_id = s.id and partner_id = v_uid and status = 'assigned' order by seq limit 1 for update;
    if v_role <> 'delivery_partner' or v_leg.id is null then raise exception 'There is no assignment waiting for you on this shipment'; end if;
    update public.shipment_route_legs set status = 'accepted', accepted_at = now() where id = v_leg.id;
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role)
      values (s.id, 'assignment_accepted', v_name || ' accepted the ' || replace(v_leg.leg_type::text, '_', '-') || ' assignment', v_uid, v_role);

  when 'pickup' then
    select * into v_leg from public.shipment_route_legs where shipment_id = s.id and leg_type in ('pickup', 'direct') for update;
    if v_role <> 'delivery_partner' or v_leg.partner_id is distinct from v_uid then raise exception 'Only the assigned pickup partner can record pickup' using errcode = '42501'; end if;
    if s.status <> 'pickup_scheduled' then raise exception 'Pickup is not expected now (shipment is "%")', public.status_label(s.status); end if;
    if v_leg.status = 'assigned' then raise exception 'Accept the assignment before recording pickup'; end if;
    v_to := 'picked_up';
    update public.shipment_route_legs set status = 'in_progress', started_at = now() where id = v_leg.id;
    update public.shipments set status = v_to, current_custodian_id = v_uid, current_custodian_label = v_name, current_hub_id = null,
      integrity_flag = integrity_flag or not v_ok, version = version + 1 where id = s.id returning * into s;
    insert into public.custody_handovers (shipment_id, tracking_id, from_user_id, from_label, to_user_id, to_label, place_label,
        package_count, expected_package_count, condition, status_at_handover, recorded_by, notes, integrity_ok)
      select s.id, s.tracking_id, s.seller_id, se.business_name, v_uid, v_name, 'Seller pickup · ' || s.origin_city,
        v_count, s.package_count, v_cond, v_to, v_uid, nullif(p ->> 'notes', ''), v_ok
      from public.sellers se where se.id = s.seller_id;
    insert into public.tracking_events (shipment_id, event_type, status_from, status_to, message, actor_id, actor_role, location_label)
      values (s.id, 'status_change', v_from, v_to, 'Package collected from seller by ' || v_name || ' (' || v_count || '/' || s.package_count || ' packages)', v_uid, v_role, s.origin_city)
      returning id into v_ev;
    perform public.notify_parties(s, 'picked_up', s.tracking_id || ' picked up', 'Your paper shipment was collected from the seller.', 'package_picked_up', v_ev);

  when 'start_transit' then
    select * into v_leg from public.shipment_route_legs where shipment_id = s.id and leg_type = 'linehaul' for update;
    if v_role <> 'delivery_partner' or v_leg.partner_id is distinct from v_uid then raise exception 'Only the assigned interstate partner can start transit' using errcode = '42501'; end if;
    if s.status <> 'dispatched' then raise exception 'Transit can start only after the origin hub dispatches the shipment'; end if;
    v_to := 'in_transit';
    update public.shipments set status = v_to, version = version + 1 where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, status_from, status_to, message, actor_id, actor_role)
      values (s.id, 'status_change', v_from, v_to, 'In transit to ' || (select name from public.hubs where id = s.destination_hub_id), v_uid, v_role) returning id into v_ev;
    perform public.notify_parties(s, 'in_transit', s.tracking_id || ' in transit', 'Your shipment is on its way between hubs.');

  when 'transit_update' then
    if not (v_role = 'delivery_partner' and exists (select 1 from public.shipment_route_legs where shipment_id = s.id and partner_id = v_uid and status = 'in_progress')) then
      raise exception 'Only the partner currently carrying this shipment can post transit updates' using errcode = '42501';
    end if;
    if coalesce(trim(p ->> 'message'), '') = '' then raise exception 'Write the update'; end if;
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role, location_label)
      values (s.id, 'transit_update', trim(p ->> 'message'), v_uid, v_role, nullif(p ->> 'location_label', ''));
    perform public.notify_parties(s, 'transit_update', s.tracking_id || ' update', trim(p ->> 'message'));

  when 'out_for_delivery' then
    select * into v_leg from public.shipment_route_legs where shipment_id = s.id and leg_type in ('direct', 'last_mile') for update;
    if v_role <> 'delivery_partner' or v_leg.partner_id is distinct from v_uid then raise exception 'Only the assigned delivery partner can start delivery' using errcode = '42501'; end if;
    if v_leg.status = 'assigned' then raise exception 'Accept the assignment first'; end if;
    if not ((s.route_type = 'direct' and s.status = 'picked_up')
         or (s.route_type = 'single_hub' and s.status = 'at_origin_hub')
         or (s.route_type = 'multi_hub' and s.status = 'at_destination_hub')) then
      raise exception 'The shipment is not ready for last-mile delivery (it is "%")', public.status_label(s.status);
    end if;
    v_to := 'out_for_delivery';
    if s.route_type <> 'direct' then
      select * into v_hub from public.hubs where id = s.current_hub_id;
      update public.shipment_route_legs set status = 'in_progress', started_at = now() where id = v_leg.id;
      insert into public.custody_handovers (shipment_id, tracking_id, from_user_id, from_label, to_user_id, to_label, hub_id, place_label,
          package_count, expected_package_count, condition, status_at_handover, recorded_by, notes, integrity_ok)
        values (s.id, s.tracking_id, v_hub.operator_id, v_hub.name, v_uid, v_name, v_hub.id, v_hub.name || ', ' || v_hub.city,
          v_count, s.package_count, v_cond, v_to, v_uid, nullif(p ->> 'notes', ''), v_ok);
    end if;
    update public.shipments set status = v_to, current_custodian_id = v_uid, current_custodian_label = v_name, current_hub_id = null,
      integrity_flag = integrity_flag or not v_ok, version = version + 1 where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, status_from, status_to, message, actor_id, actor_role)
      values (s.id, 'status_change', v_from, v_to, 'Out for delivery with ' || v_name, v_uid, v_role) returning id into v_ev;
    perform public.notify_parties(s, 'out_for_delivery', s.tracking_id || ' out for delivery', 'Your shipment is on the way to ' || s.destination_city || '.', 'out_for_delivery', v_ev);

  when 'deliver' then
    select * into v_leg from public.shipment_route_legs where shipment_id = s.id and leg_type in ('direct', 'last_mile') for update;
    if v_role <> 'delivery_partner' or v_leg.partner_id is distinct from v_uid then raise exception 'Only the assigned delivery partner can record delivery' using errcode = '42501'; end if;
    if s.status <> 'out_for_delivery' then raise exception 'Delivery can be recorded only while out for delivery'; end if;
    if coalesce(trim(p ->> 'receiver_name'), '') = '' then raise exception 'Enter the name of the person who received the shipment'; end if;
    if nullif(p ->> 'proof_path', '') is not null and split_part(p ->> 'proof_path', '/', 1) <> s.id::text then
      raise exception 'Proof file does not belong to this shipment';
    end if;
    v_to := 'awaiting_receipt_confirmation';
    update public.shipment_route_legs set status = 'completed', completed_at = now() where id = v_leg.id;
    insert into public.delivery_proofs (shipment_id, partner_id, receiver_name, storage_path, notes)
      values (s.id, v_uid, trim(p ->> 'receiver_name'), nullif(p ->> 'proof_path', ''), nullif(p ->> 'notes', ''));
    insert into public.custody_handovers (shipment_id, tracking_id, from_user_id, from_label, to_user_id, to_label, place_label,
        package_count, expected_package_count, condition, status_at_handover, recorded_by, notes, proof_path, integrity_ok)
      values (s.id, s.tracking_id, v_uid, v_name, s.customer_id, trim(p ->> 'receiver_name') || ' (recipient)', 'Delivery address · ' || s.destination_city,
        v_count, s.package_count, v_cond, v_to, v_uid, nullif(p ->> 'notes', ''), nullif(p ->> 'proof_path', ''), v_ok);
    update public.shipments set status = v_to, current_custodian_id = s.customer_id, current_custodian_label = trim(p ->> 'receiver_name') || ' (recipient)',
      integrity_flag = integrity_flag or not v_ok, version = version + 1 where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, status_from, status_to, message, actor_id, actor_role, location_label)
      values (s.id, 'status_change', v_from, v_to, 'Handed to ' || trim(p ->> 'receiver_name') || '. Waiting for the customer to confirm receipt.', v_uid, v_role, s.destination_city)
      returning id into v_ev;
    perform public.notify_parties(s, 'delivery_completed', s.tracking_id || ' delivered', 'The delivery partner recorded the handover. Please confirm receipt.', 'delivered', v_ev);

  when 'confirm_receipt' then
    if not ((v_role = 'customer' and s.customer_id = v_uid) or v_role in ('coordinator', 'admin', 'super_admin')) then
      raise exception 'Only the recipient can confirm receipt' using errcode = '42501';
    end if;
    if s.status <> 'awaiting_receipt_confirmation' then raise exception 'There is no delivery waiting for confirmation'; end if;
    if v_role <> 'customer' and coalesce(trim(p ->> 'reason'), '') = '' then raise exception 'Staff confirmation needs a reason'; end if;
    v_to := 'delivered';
    update public.shipments set status = v_to, delivered_at = now(), is_delayed = false, version = version + 1 where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, status_from, status_to, message, actor_id, actor_role)
      values (s.id, 'status_change', v_from, v_to,
        case when v_role = 'customer' then 'Receipt confirmed by the customer' else 'Receipt confirmed by staff on behalf of the customer: ' || trim(p ->> 'reason') end,
        v_uid, v_role) returning id into v_ev;
    perform public.notify_parties(s, 'receipt_confirmed', s.tracking_id || ' receipt confirmed', 'The shipment was received and is now complete.');
    perform public.notify_user(l.partner_id, s.id, 'receipt_confirmed', s.tracking_id || ' receipt confirmed', 'The customer confirmed receipt.', '/shipments/' || s.tracking_id)
      from public.shipment_route_legs l where l.shipment_id = s.id and l.leg_type in ('direct', 'last_mile');

  -- ---------------------------------------------------------- hub actions
  when 'hub_receive' then
    if v_role <> 'hub_operator' then raise exception 'Only hub operators can receive shipments' using errcode = '42501'; end if;
    if s.route_type in ('single_hub', 'multi_hub') and s.status = 'picked_up' and s.origin_hub_id in (select public.my_hub_ids()) then
      v_to := 'at_origin_hub';
      select * into v_hub from public.hubs where id = s.origin_hub_id;
      update public.shipment_route_legs set status = 'completed', completed_at = now() where shipment_id = s.id and leg_type = 'pickup';
    elsif s.route_type = 'multi_hub' and s.status in ('dispatched', 'in_transit') and s.destination_hub_id in (select public.my_hub_ids()) then
      v_to := 'at_destination_hub';
      select * into v_hub from public.hubs where id = s.destination_hub_id;
      update public.shipment_route_legs set status = 'completed', completed_at = now() where shipment_id = s.id and leg_type = 'linehaul';
    else
      raise exception 'This shipment is not expected at your hub now (it is "%")', public.status_label(s.status);
    end if;
    insert into public.custody_handovers (shipment_id, tracking_id, from_user_id, from_label, to_user_id, to_label, hub_id, place_label,
        package_count, expected_package_count, condition, status_at_handover, recorded_by, notes, integrity_ok)
      values (s.id, s.tracking_id, s.current_custodian_id, coalesce(s.current_custodian_label, 'Unknown'), v_uid, v_hub.name, v_hub.id, v_hub.name || ', ' || v_hub.city,
        v_count, s.package_count, v_cond, v_to, v_uid, nullif(p ->> 'notes', ''), v_ok);
    update public.shipments set status = v_to, current_hub_id = v_hub.id, current_custodian_id = v_uid, current_custodian_label = v_hub.name,
      last_location_label = v_hub.name || ', ' || v_hub.city, last_location_lat = null, last_location_lng = null,
      last_location_source = 'hub_scan', last_location_at = now(),
      integrity_flag = integrity_flag or not v_ok, version = version + 1 where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, status_from, status_to, message, actor_id, actor_role, hub_id, location_label, location_source)
      values (s.id, 'status_change', v_from, v_to, 'Arrived at ' || v_hub.name || ' (' || v_count || '/' || s.package_count || ' packages, ' || replace(v_cond::text, '_', ' ') || ')',
        v_uid, v_role, v_hub.id, v_hub.name || ', ' || v_hub.city, 'hub_scan') returning id into v_ev;
    perform public.notify_parties(s, 'arrived_hub', s.tracking_id || ' at ' || v_hub.name, 'Your shipment arrived at a distribution hub in ' || v_hub.city || '.');

  when 'hub_dispatch' then
    if v_role <> 'hub_operator' or s.origin_hub_id not in (select public.my_hub_ids()) then raise exception 'Only the origin hub operator can dispatch' using errcode = '42501'; end if;
    if s.route_type <> 'multi_hub' or s.status <> 'at_origin_hub' then raise exception 'Only shipments waiting at the origin hub on an interstate route can be dispatched'; end if;
    select * into v_leg from public.shipment_route_legs where shipment_id = s.id and leg_type = 'linehaul' for update;
    if v_leg.partner_id is null then raise exception 'The coordinator has not assigned an interstate partner yet'; end if;
    if v_leg.status = 'assigned' then raise exception 'The interstate partner has not accepted the assignment yet'; end if;
    select * into v_hub from public.hubs where id = s.origin_hub_id;
    select dp.* into v_partner from public.delivery_partners dp where dp.id = v_leg.partner_id;
    v_to := 'dispatched';
    update public.shipment_route_legs set status = 'in_progress', started_at = now() where id = v_leg.id;
    insert into public.custody_handovers (shipment_id, tracking_id, from_user_id, from_label, to_user_id, to_label, hub_id, place_label,
        package_count, expected_package_count, condition, status_at_handover, recorded_by, notes, integrity_ok)
      values (s.id, s.tracking_id, v_uid, v_hub.name, v_partner.id, v_partner.full_name, v_hub.id, v_hub.name || ', ' || v_hub.city,
        v_count, s.package_count, v_cond, v_to, v_uid, nullif(p ->> 'notes', ''), v_ok);
    update public.shipments set status = v_to, current_hub_id = null, current_custodian_id = v_partner.id, current_custodian_label = v_partner.full_name,
      integrity_flag = integrity_flag or not v_ok, version = version + 1 where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, status_from, status_to, message, actor_id, actor_role, hub_id, location_label)
      values (s.id, 'status_change', v_from, v_to, 'Dispatched from ' || v_hub.name || ' with ' || v_partner.full_name, v_uid, v_role, v_hub.id, v_hub.city)
      returning id into v_ev;
    perform public.notify_parties(s, 'dispatched', s.tracking_id || ' dispatched', 'Your shipment left ' || v_hub.city || ' for ' || s.destination_city || '.', 'dispatched', v_ev);
    perform public.notify_user(h.operator_id, s.id, 'incoming_to_hub', s.tracking_id || ' heading to ' || h.name, 'Dispatched from ' || v_hub.name, '/shipments/' || s.tracking_id)
      from public.hubs h where h.id = s.destination_hub_id;

  -- ---------------------------------------------------------- exceptions and notes (no status change)
  when 'report_delay' then
    if not (v_role in ('coordinator', 'admin', 'super_admin', 'hub_operator') or exists (select 1 from public.shipment_route_legs where shipment_id = s.id and partner_id = v_uid)) then
      raise exception 'You cannot report a delay on this shipment' using errcode = '42501';
    end if;
    if s.status in ('delivered', 'cancelled', 'rejected', 'pending_approval') then raise exception 'Delays can be reported only on active shipments'; end if;
    if coalesce(trim(p ->> 'reason'), '') = '' then raise exception 'Describe the delay'; end if;
    update public.shipments set is_delayed = true, delay_reason = trim(p ->> 'reason'), version = version + 1 where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role)
      values (s.id, 'delay_reported', 'Delay reported: ' || trim(p ->> 'reason'), v_uid, v_role) returning id into v_ev;
    perform public.notify_parties(s, 'shipment_delayed', s.tracking_id || ' delayed', trim(p ->> 'reason'), 'delayed', v_ev);
    perform public.notify_role('coordinator', s.id, 'shipment_delayed', s.tracking_id || ' delayed', trim(p ->> 'reason'), '/shipments/' || s.tracking_id);

  when 'clear_delay' then
    if not (v_role in ('coordinator', 'admin', 'super_admin', 'hub_operator') or exists (select 1 from public.shipment_route_legs where shipment_id = s.id and partner_id = v_uid)) then
      raise exception 'You cannot clear the delay on this shipment' using errcode = '42501';
    end if;
    if not s.is_delayed then raise exception 'This shipment is not marked as delayed'; end if;
    update public.shipments set is_delayed = false, version = version + 1 where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role)
      values (s.id, 'delay_cleared', 'Back on schedule' || coalesce(': ' || nullif(trim(p ->> 'note'), ''), ''), v_uid, v_role);

  when 'report_location' then
    if not (v_role = 'delivery_partner' and exists (select 1 from public.shipment_route_legs where shipment_id = s.id and partner_id = v_uid and status in ('accepted', 'in_progress'))) then
      raise exception 'Only a partner working on this shipment can report its location' using errcode = '42501';
    end if;
    if coalesce(trim(p ->> 'label'), '') = '' then raise exception 'Describe the location'; end if;
    if coalesce(p ->> 'source', 'manual') not in ('manual', 'browser_geolocation') then raise exception 'Unknown location source'; end if;
    update public.shipments set last_location_label = trim(p ->> 'label'),
      last_location_lat = (p ->> 'lat')::double precision, last_location_lng = (p ->> 'lng')::double precision,
      last_location_source = coalesce(p ->> 'source', 'manual'), last_location_at = now(), version = version + 1
    where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role, location_label, lat, lng, location_source)
      values (s.id, 'location_reported',
        case when p ->> 'source' = 'browser_geolocation' then 'Location shared from the partner''s device: ' else 'Location reported by partner: ' end || trim(p ->> 'label'),
        v_uid, v_role, trim(p ->> 'label'), (p ->> 'lat')::double precision, (p ->> 'lng')::double precision, coalesce(p ->> 'source', 'manual'));

  when 'add_note' then
    if v_role in ('customer', 'seller') then raise exception 'Use "Report an issue" instead' using errcode = '42501'; end if;
    if coalesce(trim(p ->> 'note'), '') = '' then raise exception 'Write the note'; end if;
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role)
      values (s.id, 'note', trim(p ->> 'note'), v_uid, v_role);

  when 'report_issue' then
    if coalesce(p ->> 'issue_type', '') not in ('damaged', 'missing', 'incorrect', 'other') then raise exception 'Choose the kind of issue'; end if;
    if coalesce(trim(p ->> 'description'), '') = '' then raise exception 'Describe the issue'; end if;
    update public.shipments set has_open_issue = true, version = version + 1 where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role, metadata)
      values (s.id, 'issue_reported', 'Issue reported (' || (p ->> 'issue_type') || '): ' || trim(p ->> 'description'), v_uid, v_role,
        jsonb_build_object('issue_type', p ->> 'issue_type')) returning id into v_ev;
    perform public.notify_role('coordinator', s.id, 'issue_reported', 'Issue on ' || s.tracking_id, trim(p ->> 'description'), '/shipments/' || s.tracking_id);
    perform public.notify_role('admin', s.id, 'issue_reported', 'Issue on ' || s.tracking_id, trim(p ->> 'description'), '/shipments/' || s.tracking_id);
    if v_uid <> s.seller_id then
      perform public.notify_user(s.seller_id, s.id, 'issue_reported', 'Issue on ' || s.tracking_id, trim(p ->> 'description'), '/shipments/' || s.tracking_id);
    end if;

  when 'resolve_issue' then
    if v_role not in ('coordinator', 'admin', 'super_admin') then raise exception 'Only coordinators can resolve issues' using errcode = '42501'; end if;
    if coalesce(trim(p ->> 'resolution'), '') = '' then raise exception 'Describe the resolution'; end if;
    update public.shipments set has_open_issue = false, integrity_flag = case when (p ->> 'clear_integrity')::boolean then false else integrity_flag end,
      version = version + 1 where id = s.id returning * into s;
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role)
      values (s.id, 'issue_resolved', 'Resolved: ' || trim(p ->> 'resolution'), v_uid, v_role);
    perform public.notify_parties(s, 'issue_resolved', 'Issue resolved on ' || s.tracking_id, trim(p ->> 'resolution'));

  when 'correction' then
    if v_role not in ('coordinator', 'admin', 'super_admin') then raise exception 'Only coordinators can add corrections' using errcode = '42501'; end if;
    if coalesce(trim(p ->> 'note'), '') = '' then raise exception 'Describe the correction'; end if;
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role, metadata)
      values (s.id, 'correction', 'Correction: ' || trim(p ->> 'note'), v_uid, v_role,
        jsonb_build_object('corrects_event_id', nullif(p ->> 'event_id', '')));
    perform public.write_audit('shipment_correction', 'shipment', s.id::text, p);

  else
    raise exception 'Unknown action %', p_action;
  end case;

  -- Integrity checks recorded as their own events, so they stay visible in the passport.
  if p_action in ('pickup', 'hub_receive', 'hub_dispatch', 'out_for_delivery', 'deliver') and not v_ok then
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role, metadata)
      values (s.id, 'integrity_warning',
        'Integrity check: ' || v_count || ' of ' || s.package_count || ' packages, condition ' || replace(v_cond::text, '_', ' '),
        v_uid, v_role, jsonb_build_object('counted', v_count, 'expected', s.package_count, 'condition', v_cond));
    perform public.notify_role('coordinator', s.id, 'integrity_warning', 'Integrity warning on ' || s.tracking_id,
      v_count || '/' || s.package_count || ' packages, ' || replace(v_cond::text, '_', ' '), '/shipments/' || s.tracking_id);
  end if;

  return s;
end $$;

-- ================================================================ lookups
-- Resolve a scanned / typed tracking ID. Returns nothing if the caller may not see it.
create or replace function public.find_shipment(p_tracking text) returns public.shipments
language sql stable security definer set search_path = public as $$
  select s.* from public.shipments s
  where s.tracking_id = upper(trim(regexp_replace(p_tracking, '^.*/', '')))
    and public.can_view_shipment(s.id)
$$;

-- Names of the people on a shipment, for whoever may see the shipment.
create or replace function public.shipment_participants(p_shipment uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.can_view_shipment(p_shipment) then jsonb_build_object(
    'seller', (select jsonb_build_object('business_name', se.business_name, 'city', se.city, 'state', se.state, 'phone', se.phone, 'email', se.email)
               from public.shipments s join public.sellers se on se.id = s.seller_id where s.id = p_shipment),
    'legs', coalesce((select jsonb_agg(jsonb_build_object(
               'id', l.id, 'seq', l.seq, 'leg_type', l.leg_type, 'status', l.status,
               'partner_id', l.partner_id, 'partner_name', dp.full_name, 'partner_phone', dp.phone, 'vehicle_type', dp.vehicle_type,
               'from_hub', fh.name, 'from_hub_city', fh.city, 'to_hub', th.name, 'to_hub_city', th.city,
               'accepted_at', l.accepted_at, 'started_at', l.started_at, 'completed_at', l.completed_at) order by l.seq)
             from public.shipment_route_legs l
             left join public.delivery_partners dp on dp.id = l.partner_id
             left join public.hubs fh on fh.id = l.from_hub_id
             left join public.hubs th on th.id = l.to_hub_id
             where l.shipment_id = p_shipment), '[]'::jsonb)
  ) end
$$;

-- ================================================================ notifications
create or replace function public.mark_notifications_read(p_ids uuid[] default null) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics n = row_count;
  return n;
end $$;

-- ================================================================ self-service profile & applications
create or replace function public.update_my_profile(p_full_name text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if coalesce(trim(p_full_name), '') = '' then raise exception 'Name is required'; end if;
  update public.profiles set full_name = trim(p_full_name), phone = nullif(trim(p_phone), '') where id = auth.uid();
  update public.customers set full_name = trim(p_full_name), phone = nullif(trim(p_phone), '') where id = auth.uid();
end $$;

create or replace function public.submit_seller_application(p jsonb) returns public.sellers
language plpgsql security definer set search_path = public as $$
declare v public.sellers; v_email text;
begin
  if not public.has_role('seller') then raise exception 'Only seller accounts can submit a seller application' using errcode = '42501'; end if;
  select * into v from public.sellers where id = auth.uid();
  if v.id is not null and v.status in ('approved', 'suspended', 'under_review') then
    raise exception 'Your application is % and cannot be edited now', v.status;
  end if;
  select email into v_email from public.profiles where id = auth.uid();
  insert into public.sellers (id, business_name, representative_name, email, phone, address, city, state, pin_code,
      registration_number, gstin, pickup_address, pickup_city, pickup_state, pickup_pin_code, status, rejection_reason)
  values (auth.uid(), trim(p ->> 'business_name'), trim(p ->> 'representative_name'), v_email, trim(p ->> 'phone'),
      trim(p ->> 'address'), trim(p ->> 'city'), trim(p ->> 'state'), trim(p ->> 'pin_code'),
      nullif(trim(p ->> 'registration_number'), ''), nullif(upper(trim(p ->> 'gstin')), ''),
      trim(p ->> 'pickup_address'), trim(p ->> 'pickup_city'), trim(p ->> 'pickup_state'), trim(p ->> 'pickup_pin_code'), 'pending', null)
  on conflict (id) do update set business_name = excluded.business_name, representative_name = excluded.representative_name,
      phone = excluded.phone, address = excluded.address, city = excluded.city, state = excluded.state, pin_code = excluded.pin_code,
      registration_number = excluded.registration_number, gstin = excluded.gstin, pickup_address = excluded.pickup_address,
      pickup_city = excluded.pickup_city, pickup_state = excluded.pickup_state, pickup_pin_code = excluded.pickup_pin_code,
      status = 'pending', rejection_reason = null
  returning * into v;
  perform public.notify_role('admin', null, 'seller_application', 'Seller application: ' || v.business_name, v.city || ', ' || v.state, '/admin/verifications');
  return v;
end $$;

create or replace function public.register_seller_document(p_path text, p_file_name text, p_doc_type text) returns public.seller_documents
language plpgsql security definer set search_path = public as $$
declare d public.seller_documents;
begin
  if not public.has_role('seller') then raise exception 'Only sellers can upload documents' using errcode = '42501'; end if;
  if split_part(p_path, '/', 1) <> auth.uid()::text then raise exception 'Invalid document path'; end if;
  insert into public.seller_documents (seller_id, storage_path, file_name, doc_type)
    values (auth.uid(), p_path, p_file_name, coalesce(nullif(p_doc_type, ''), 'other')) returning * into d;
  return d;
end $$;

create or replace function public.submit_partner_application(p jsonb) returns public.delivery_partners
language plpgsql security definer set search_path = public as $$
declare v public.delivery_partners;
begin
  if not public.has_role('delivery_partner') then raise exception 'Only delivery partner accounts can apply' using errcode = '42501'; end if;
  select * into v from public.delivery_partners where id = auth.uid();
  if v.id is not null and v.status in ('approved', 'suspended', 'under_review') then
    raise exception 'Your application is % and cannot be edited now', v.status;
  end if;
  insert into public.delivery_partners (id, full_name, phone, vehicle_type, vehicle_number, service_area, service_states, status)
  values (auth.uid(), trim(p ->> 'full_name'), trim(p ->> 'phone'), p ->> 'vehicle_type', nullif(trim(p ->> 'vehicle_number'), ''),
      trim(p ->> 'service_area'), coalesce(array(select jsonb_array_elements_text(p -> 'service_states')), '{}'), 'pending')
  on conflict (id) do update set full_name = excluded.full_name, phone = excluded.phone, vehicle_type = excluded.vehicle_type,
      vehicle_number = excluded.vehicle_number, service_area = excluded.service_area, service_states = excluded.service_states,
      status = 'pending', rejection_reason = null
  returning * into v;
  perform public.notify_role('admin', null, 'partner_application', 'Delivery partner application: ' || v.full_name, v.service_area, '/admin/verifications');
  return v;
end $$;

-- ================================================================ administration
create or replace function public.review_seller(p_seller uuid, p_decision public.verification_status, p_reason text default null) returns public.sellers
language plpgsql security definer set search_path = public as $$
declare v public.sellers;
begin
  if not public.is_admin() then raise exception 'Only administrators can review sellers' using errcode = '42501'; end if;
  if p_decision in ('rejected', 'suspended') and coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required'; end if;
  update public.sellers set status = p_decision, rejection_reason = case when p_decision in ('rejected', 'suspended') then trim(p_reason) end,
    reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_seller returning * into v;
  if v.id is null then raise exception 'Seller not found'; end if;
  perform public.write_audit('seller_' || p_decision, 'seller', p_seller::text, jsonb_build_object('reason', p_reason, 'business', v.business_name));
  perform public.notify_user(p_seller, null,
    case when p_decision = 'approved' then 'seller_approved' when p_decision = 'rejected' then 'seller_rejected' else 'seller_status' end,
    case p_decision when 'approved' then 'Seller account approved' when 'rejected' then 'Seller application rejected'
      when 'under_review' then 'Application under review' when 'suspended' then 'Seller account suspended' else 'Application updated' end,
    coalesce(trim(p_reason), case when p_decision = 'approved' then 'You can now create shipment requests.' else 'Your application status changed.' end),
    '/seller/profile');
  return v;
end $$;

create or replace function public.review_partner(p_partner uuid, p_decision public.verification_status, p_reason text default null) returns public.delivery_partners
language plpgsql security definer set search_path = public as $$
declare v public.delivery_partners;
begin
  if not public.is_admin() then raise exception 'Only administrators can review delivery partners' using errcode = '42501'; end if;
  if p_decision in ('rejected', 'suspended') and coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required'; end if;
  update public.delivery_partners set status = p_decision, rejection_reason = case when p_decision in ('rejected', 'suspended') then trim(p_reason) end,
    reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_partner returning * into v;
  if v.id is null then raise exception 'Delivery partner not found'; end if;
  perform public.write_audit('partner_' || p_decision, 'delivery_partner', p_partner::text, jsonb_build_object('reason', p_reason, 'name', v.full_name));
  perform public.notify_user(p_partner, null, 'partner_status',
    case p_decision when 'approved' then 'Delivery partner account approved' when 'rejected' then 'Application rejected' else 'Application ' || replace(p_decision::text, '_', ' ') end,
    coalesce(trim(p_reason), case when p_decision = 'approved' then 'You can now receive assignments.' else 'Your application status changed.' end),
    '/delivery/profile');
  return v;
end $$;

-- Role changes. Nobody can grant super_admin here; only a super admin can grant admin.
create or replace function public.set_user_role(p_user uuid, p_role public.app_role) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_me public.app_role := public.my_role();
  v_current public.app_role;
  v_profile public.profiles;
begin
  if v_me not in ('admin', 'super_admin') then raise exception 'Only administrators can change roles' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own role' using errcode = '42501'; end if;
  if p_role = 'super_admin' then raise exception 'Super Admin can only be provisioned on the server' using errcode = '42501'; end if;
  select role into v_current from public.user_roles where user_id = p_user;
  select * into v_profile from public.profiles where id = p_user;
  if v_profile.id is null then raise exception 'User not found'; end if;
  if v_current = 'super_admin' then raise exception 'The Super Admin role cannot be changed here' using errcode = '42501'; end if;
  if v_me = 'admin' and (p_role = 'admin' or v_current = 'admin') then
    raise exception 'Only the Super Admin can grant or remove the Admin role' using errcode = '42501';
  end if;

  insert into public.user_roles (user_id, role, assigned_by) values (p_user, p_role, auth.uid())
    on conflict (user_id) do update set role = excluded.role, assigned_by = excluded.assigned_by, updated_at = now();

  if p_role = 'customer' then
    insert into public.customers (id, full_name, email, phone) values (p_user, v_profile.full_name, v_profile.email, v_profile.phone)
      on conflict (id) do nothing;
    perform public.link_customer_shipments_for(p_user);
  end if;
  if p_role <> 'hub_operator' and v_current = 'hub_operator' then
    update public.hubs set operator_id = null where operator_id = p_user;
  end if;

  perform public.write_audit('role_changed', 'user', p_user::text, jsonb_build_object('from', v_current, 'to', p_role, 'email', v_profile.email));
  perform public.notify_user(p_user, null, 'role_changed', 'Your role changed', 'You are now: ' || replace(p_role::text, '_', ' ') || '. Sign in again to load your dashboard.', '/');
end $$;

create or replace function public.set_account_status(p_user uuid, p_status text, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_me public.app_role := public.my_role(); v_target public.app_role;
begin
  if v_me not in ('admin', 'super_admin') then raise exception 'Only administrators can suspend accounts' using errcode = '42501'; end if;
  if p_status not in ('active', 'suspended') then raise exception 'Unknown status'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own account status' using errcode = '42501'; end if;
  select role into v_target from public.user_roles where user_id = p_user;
  if v_target = 'super_admin' or (v_me = 'admin' and v_target = 'admin') then
    raise exception 'You cannot change the status of this account' using errcode = '42501';
  end if;
  update public.profiles set account_status = p_status where id = p_user;
  perform public.write_audit('account_' || p_status, 'user', p_user::text, jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.upsert_hub(p jsonb) returns public.hubs
language plpgsql security definer set search_path = public as $$
declare h public.hubs; v_op uuid := nullif(p ->> 'operator_id', '')::uuid;
begin
  if not public.is_admin() then raise exception 'Only administrators can manage hubs' using errcode = '42501'; end if;
  if v_op is not null and not exists (select 1 from public.user_roles where user_id = v_op and role = 'hub_operator') then
    raise exception 'The selected operator does not have the Hub Operator role';
  end if;
  if nullif(p ->> 'id', '') is null then
    insert into public.hubs (hub_code, name, address, city, state, pin_code, operator_id, is_active, is_demo)
    values (upper(trim(p ->> 'hub_code')), trim(p ->> 'name'), trim(p ->> 'address'), trim(p ->> 'city'), trim(p ->> 'state'),
      trim(p ->> 'pin_code'), v_op, coalesce((p ->> 'is_active')::boolean, true), coalesce((p ->> 'is_demo')::boolean, false))
    returning * into h;
  else
    update public.hubs set hub_code = upper(trim(p ->> 'hub_code')), name = trim(p ->> 'name'), address = trim(p ->> 'address'),
      city = trim(p ->> 'city'), state = trim(p ->> 'state'), pin_code = trim(p ->> 'pin_code'), operator_id = v_op,
      is_active = coalesce((p ->> 'is_active')::boolean, true)
    where id = (p ->> 'id')::uuid returning * into h;
  end if;
  perform public.write_audit('hub_saved', 'hub', h.id::text, p);
  if v_op is not null then
    perform public.notify_user(v_op, null, 'hub_assigned', 'Hub assigned: ' || h.name, h.city || ', ' || h.state, '/hub');
  end if;
  return h;
end $$;

create or replace function public.update_app_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('super_admin') then raise exception 'Only the Super Admin can change application settings' using errcode = '42501'; end if;
  update public.app_settings set value = p_value, updated_by = auth.uid(), updated_at = now() where key = p_key;
  if not found then raise exception 'Unknown setting %', p_key; end if;
  perform public.write_audit('setting_changed', 'app_setting', p_key, jsonb_build_object('value', p_value));
end $$;

-- Directory for administrators: every account with its role.
create or replace function public.admin_user_directory() returns table (
  id uuid, email text, full_name text, phone text, role public.app_role, account_status text, created_at timestamptz,
  email_confirmed boolean, last_sign_in_at timestamptz)
language sql stable security definer set search_path = public, auth as $$
  select p.id, p.email, p.full_name, p.phone, ur.role, p.account_status, p.created_at,
    u.email_confirmed_at is not null, u.last_sign_in_at
  from public.profiles p
  left join public.user_roles ur on ur.user_id = p.id
  left join auth.users u on u.id = p.id
  where public.is_admin()
  order by p.created_at desc
$$;

-- Execute rights are set in 0005.
