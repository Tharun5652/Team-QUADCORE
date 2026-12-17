-- QUADTRACK — 0002 roles, helpers and sign-up handling
-- Authorization reads user_roles (written only by trusted functions), never user metadata.

create or replace function public.my_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select ur.role
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id
  where ur.user_id = auth.uid() and p.account_status = 'active'
$$;

create or replace function public.has_role(variadic roles public.app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = any (roles), false)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role('admin', 'super_admin')
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role('admin', 'super_admin', 'coordinator')
$$;

create or replace function public.my_hub_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select h.id from public.hubs h
  where h.operator_id = auth.uid() and public.has_role('hub_operator')
$$;

-- The one place that decides who may read a shipment and everything hanging off it.
create or replace function public.can_view_shipment(p_shipment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.shipments s
    where s.id = p_shipment
      and public.my_role() is not null
      and (
        public.is_staff()
        or (s.seller_id = auth.uid() and public.has_role('seller'))
        or (s.customer_id = auth.uid() and public.has_role('customer'))
        or (public.has_role('hub_operator') and (s.origin_hub_id in (select public.my_hub_ids()) or s.destination_hub_id in (select public.my_hub_ids())))
        or (public.has_role('delivery_partner') and exists (
              select 1 from public.shipment_route_legs l
              where l.shipment_id = s.id and l.partner_id = auth.uid() and l.status <> 'cancelled'))
      )
  )
$$;

create or replace function public.write_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.audit_logs (actor_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'))
$$;

create or replace function public.notify_user(p_user uuid, p_shipment uuid, p_type text, p_title text, p_body text, p_link text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, shipment_id, type, title, body, link)
  select p_user, p_shipment, p_type, p_title, p_body, p_link
  where p_user is not null
$$;

create or replace function public.notify_role(p_role public.app_role, p_shipment uuid, p_type text, p_title text, p_body text, p_link text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, shipment_id, type, title, body, link)
  select ur.user_id, p_shipment, p_type, p_title, p_body, p_link
  from public.user_roles ur join public.profiles p on p.id = ur.user_id
  where ur.role = p_role and p.account_status = 'active'
$$;

-- Link shipments addressed to this customer's email, only once the email is verified.
create or replace function public.link_customer_shipments_for(p_user uuid) returns integer
language plpgsql security definer set search_path = public, auth as $$
declare
  v_email text;
  v_count integer;
begin
  select lower(u.email) into v_email
  from auth.users u
  join public.user_roles ur on ur.user_id = u.id and ur.role = 'customer'
  where u.id = p_user and u.email_confirmed_at is not null;

  if v_email is null then
    return 0;
  end if;

  with linked as (
    update public.shipments s set customer_id = p_user
    where lower(s.customer_email) = v_email and s.customer_id is null
    returning s.id, s.tracking_id
  ), ev as (
    insert into public.tracking_events (shipment_id, event_type, message, actor_id, actor_role)
    select id, 'customer_linked', 'Recipient verified their email and was linked to this shipment', p_user, 'customer' from linked
  )
  select count(*) into v_count from linked;
  return v_count;
end $$;

create or replace function public.link_my_shipments() returns integer
language sql security definer set search_path = public as $$
  select public.link_customer_shipments_for(auth.uid())
$$;

-- New account: profile + a public role. Staff roles are never taken from sign-up data.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}');
  requested text := meta ->> 'requested_role';
  v_role public.app_role;
  v_name text := coalesce(nullif(meta ->> 'full_name', ''), nullif(meta ->> 'name', ''), split_part(new.email, '@', 1));
begin
  v_role := case when requested in ('seller', 'delivery_partner') then requested::public.app_role else 'customer' end;

  insert into public.profiles (id, full_name, email, phone)
  values (new.id, v_name, coalesce(new.email, ''), nullif(meta ->> 'phone', ''));

  insert into public.user_roles (user_id, role) values (new.id, v_role);

  if v_role = 'customer' then
    insert into public.customers (id, full_name, email, phone)
    values (new.id, v_name, coalesce(new.email, ''), nullif(meta ->> 'phone', ''));
  elsif v_role = 'seller' then
    begin
      insert into public.sellers (id, business_name, representative_name, email, phone, address, city, state, pin_code,
        registration_number, gstin, pickup_address, pickup_city, pickup_state, pickup_pin_code)
      values (new.id,
        meta ->> 'business_name', coalesce(meta ->> 'representative_name', v_name), new.email, meta ->> 'phone',
        meta ->> 'address', meta ->> 'city', meta ->> 'state', meta ->> 'pin_code',
        nullif(meta ->> 'registration_number', ''), nullif(upper(meta ->> 'gstin'), ''),
        coalesce(nullif(meta ->> 'pickup_address', ''), meta ->> 'address'),
        coalesce(nullif(meta ->> 'pickup_city', ''), meta ->> 'city'),
        coalesce(nullif(meta ->> 'pickup_state', ''), meta ->> 'state'),
        coalesce(nullif(meta ->> 'pickup_pin_code', ''), meta ->> 'pin_code'));
    exception when others then
      -- Incomplete application data: the seller completes the application after signing in.
      null;
    end;
  elsif v_role = 'delivery_partner' then
    begin
      insert into public.delivery_partners (id, full_name, phone, vehicle_type, vehicle_number, service_area, service_states)
      values (new.id, v_name, meta ->> 'phone', meta ->> 'vehicle_type', nullif(meta ->> 'vehicle_number', ''),
        meta ->> 'service_area',
        coalesce(array(select jsonb_array_elements_text(meta -> 'service_states')), '{}'));
    exception when others then
      null;
    end;
  end if;

  if new.email_confirmed_at is not null then
    perform public.link_customer_shipments_for(new.id);
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_confirmed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    perform public.link_customer_shipments_for(new.id);
  end if;
  return new;
end $$;

create trigger on_auth_user_confirmed after update of email_confirmed_at on auth.users
  for each row execute function public.handle_user_email_confirmed();

-- One-time, server-side only: make an existing account the Super Admin.
-- Run from the Supabase SQL editor or with the service role. Not callable from the browser.
create or replace function public.bootstrap_super_admin(p_email text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from public.profiles where lower(email) = lower(p_email);
  if v_id is null then
    raise exception 'No account with email %; create it first', p_email;
  end if;
  insert into public.user_roles (user_id, role) values (v_id, 'super_admin')
    on conflict (user_id) do update set role = 'super_admin', updated_at = now();
  insert into public.audit_logs (actor_id, action, entity, entity_id, details)
    values (null, 'bootstrap_super_admin', 'user', v_id::text, jsonb_build_object('email', p_email));
  return v_id;
end $$;
revoke all on function public.bootstrap_super_admin(text) from public, anon, authenticated;
revoke all on function public.link_customer_shipments_for(uuid) from public, anon, authenticated;
revoke all on function public.notify_user(uuid, uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.notify_role(public.app_role, uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.write_audit(text, text, text, jsonb) from public, anon, authenticated;
