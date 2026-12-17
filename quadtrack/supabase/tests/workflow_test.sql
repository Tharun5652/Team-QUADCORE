-- QUADTRACK workflow test. Run in the Supabase SQL editor on a DEVELOPMENT project only.
-- Creates 12 temporary users (*@quadtrack.test), runs the full interstate journey as each role,
-- tries forbidden actions, prints results, then removes everything it created.

-- ---------------------------------------------------------------- 1. temporary users
do $$
declare r record;
begin
  for r in select * from (values
    ('11111111-0000-0000-0000-000000000001'::uuid, 'qt-super@quadtrack.test', '{"full_name":"Test Super"}'::jsonb),
    ('11111111-0000-0000-0000-000000000002', 'qt-admin@quadtrack.test', '{"full_name":"Test Admin"}'),
    ('11111111-0000-0000-0000-000000000003', 'qt-coord@quadtrack.test', '{"full_name":"Test Coordinator"}'),
    ('11111111-0000-0000-0000-000000000004', 'qt-seller@quadtrack.test', '{"full_name":"Test Seller","requested_role":"seller","business_name":"Test Paper Mills (TEST)","phone":"9800000001","address":"1 Test Road","city":"Bengaluru","state":"Karnataka","pin_code":"560002","gstin":"29ABCDE1234F1Z5"}'),
    ('11111111-0000-0000-0000-000000000005', 'qt-hub1@quadtrack.test', '{"full_name":"Test Hub BLR"}'),
    ('11111111-0000-0000-0000-000000000006', 'qt-hub2@quadtrack.test', '{"full_name":"Test Hub HYD"}'),
    ('11111111-0000-0000-0000-000000000007', 'qt-driver1@quadtrack.test', '{"full_name":"Test Pickup Driver","requested_role":"delivery_partner","phone":"9800000002","vehicle_type":"van","service_area":"Bengaluru"}'),
    ('11111111-0000-0000-0000-000000000008', 'qt-driver2@quadtrack.test', '{"full_name":"Test Linehaul Driver","requested_role":"delivery_partner","phone":"9800000003","vehicle_type":"truck","service_area":"KA-TS corridor"}'),
    ('11111111-0000-0000-0000-000000000009', 'qt-driver3@quadtrack.test', '{"full_name":"Test LastMile Driver","requested_role":"delivery_partner","phone":"9800000004","vehicle_type":"bike","service_area":"Hyderabad"}'),
    ('11111111-0000-0000-0000-000000000010', 'qt-customer@quadtrack.test', '{"full_name":"Test Customer"}'),
    ('11111111-0000-0000-0000-000000000011', 'qt-other@quadtrack.test', '{"full_name":"Unrelated Customer"}'),
    ('11111111-0000-0000-0000-000000000012', 'qt-admin2@quadtrack.test', '{"full_name":"Test Requested Admin","requested_role":"admin"}')
  ) as t(id, email, meta) loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', r.id, 'authenticated', 'authenticated', r.email, '', now(), r.meta, '{"provider":"email"}', now(), now());
  end loop;
end $$;

-- ---------------------------------------------------------------- 2. journey + forbidden actions
create temp table t_log (n serial, step text, ok boolean, detail text);
do $$
declare
  SUP uuid := '11111111-0000-0000-0000-000000000001'; ADM uuid := '11111111-0000-0000-0000-000000000002';
  COO uuid := '11111111-0000-0000-0000-000000000003'; SEL uuid := '11111111-0000-0000-0000-000000000004';
  HB1 uuid := '11111111-0000-0000-0000-000000000005'; HB2 uuid := '11111111-0000-0000-0000-000000000006';
  D1 uuid := '11111111-0000-0000-0000-000000000007'; D2 uuid := '11111111-0000-0000-0000-000000000008';
  D3 uuid := '11111111-0000-0000-0000-000000000009'; CUS uuid := '11111111-0000-0000-0000-000000000010';
  OTH uuid := '11111111-0000-0000-0000-000000000011'; ADM2 uuid := '11111111-0000-0000-0000-000000000012';
  blr uuid; hyd uuid; s public.shipments; sid uuid;
begin
  insert into t_log(step,ok,detail) select 'sign-up asking for admin got customer', role = 'customer', role::text from user_roles where user_id = ADM2;
  perform public.bootstrap_super_admin('qt-super@quadtrack.test');
  select id into blr from hubs where hub_code='DEMO-KA-01'; select id into hyd from hubs where hub_code='DEMO-TS-01';
  perform set_config('request.jwt.claims', json_build_object('sub', SUP, 'role','authenticated')::text, true);
  perform public.set_user_role(ADM, 'admin'); insert into t_log(step,ok) values ('super: grant admin', true);
  perform set_config('request.jwt.claims', json_build_object('sub', ADM, 'role','authenticated')::text, true);
  begin perform public.set_user_role(ADM2, 'admin'); insert into t_log(step,ok) values ('NEG admin grants admin', false);
  exception when others then insert into t_log(step,ok,detail) values ('NEG admin grants admin refused', true, sqlerrm); end;
  begin perform public.set_user_role(SUP, 'customer'); insert into t_log(step,ok) values ('NEG admin demotes super', false);
  exception when others then insert into t_log(step,ok,detail) values ('NEG admin demotes super refused', true, sqlerrm); end;
  perform public.set_user_role(COO, 'coordinator'); perform public.set_user_role(HB1, 'hub_operator'); perform public.set_user_role(HB2, 'hub_operator');
  perform public.upsert_hub(jsonb_build_object('id', blr, 'hub_code','DEMO-KA-01','name','Demo Hub · Bengaluru','address','Demo Logistics Park, Plot 1 (demonstration address)','city','Bengaluru','state','Karnataka','pin_code','560001','operator_id',HB1));
  perform public.upsert_hub(jsonb_build_object('id', hyd, 'hub_code','DEMO-TS-01','name','Demo Hub · Hyderabad','address','Demo Logistics Park, Plot 2 (demonstration address)','city','Hyderabad','state','Telangana','pin_code','500001','operator_id',HB2));
  perform set_config('request.jwt.claims', json_build_object('sub', SEL, 'role','authenticated')::text, true);
  begin perform public.create_shipment('{}'); insert into t_log(step,ok) values ('NEG unapproved seller creates', false);
  exception when others then insert into t_log(step,ok,detail) values ('NEG unapproved seller blocked', true, sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', ADM, 'role','authenticated')::text, true);
  perform public.review_seller(SEL, 'approved');
  perform public.review_partner(D1, 'approved'); perform public.review_partner(D2, 'approved'); perform public.review_partner(D3, 'approved');
  perform set_config('request.jwt.claims', json_build_object('sub', SEL, 'role','authenticated')::text, true);
  s := public.create_shipment(jsonb_build_object('customer_name','Test Customer','customer_email','QT-Customer@quadtrack.test','customer_phone','9800000010',
    'delivery_address','42 Test Street','destination_city','Hyderabad','destination_state','Telangana','destination_pin_code','500032',
    'paper_type','Copier paper','paper_size','A4','gsm',75,'quantity',200,'quantity_unit','reams','package_count',10,'total_weight_kg',500,
    'priority','express','expected_delivery_date', (current_date + 5)::text, 'handling_instructions','Keep dry'));
  sid := s.id;
  insert into t_log(step,ok,detail) values ('seller: shipment created + verified customer linked', s.tracking_id ~ '^QT-\d{4}-' and s.customer_id = CUS, s.tracking_id);
  perform set_config('request.jwt.claims', json_build_object('sub', COO, 'role','authenticated')::text, true);
  s := public.shipment_action(sid, 'approve', '{}', 'pending_approval');
  begin perform public.shipment_action(sid, 'approve', '{}', 'pending_approval'); insert into t_log(step,ok) values ('NEG duplicate approve', false);
  exception when others then insert into t_log(step,ok,detail) values ('NEG duplicate approve refused', true, sqlerrm); end;
  s := public.shipment_action(sid, 'plan_route', jsonb_build_object('route_type','multi_hub','origin_hub_id',blr,'destination_hub_id',hyd,'pickup_partner_id',D1,'linehaul_partner_id',D2));
  insert into t_log(step,ok,detail) values ('coord: approved + route planned', s.status = 'pickup_scheduled', s.status::text);
  perform set_config('request.jwt.claims', json_build_object('sub', D2, 'role','authenticated')::text, true);
  begin perform public.shipment_action(sid, 'pickup', '{}'); insert into t_log(step,ok) values ('NEG wrong partner pickup', false);
  exception when others then insert into t_log(step,ok,detail) values ('NEG wrong partner pickup refused', true, sqlerrm); end;
  perform public.shipment_action(sid, 'accept_leg', '{}');
  perform set_config('request.jwt.claims', json_build_object('sub', D1, 'role','authenticated')::text, true);
  begin perform public.shipment_action(sid, 'pickup', '{}'); insert into t_log(step,ok) values ('NEG pickup before accept', false);
  exception when others then insert into t_log(step,ok,detail) values ('NEG pickup before accept refused', true, sqlerrm); end;
  perform public.shipment_action(sid, 'accept_leg', '{}');
  s := public.shipment_action(sid, 'pickup', '{"package_count":10,"condition":"good"}', 'pickup_scheduled');
  insert into t_log(step,ok,detail) values ('driver1: picked up', s.status='picked_up', s.status::text);
  perform set_config('request.jwt.claims', json_build_object('sub', HB2, 'role','authenticated')::text, true);
  begin perform public.shipment_action(sid, 'hub_receive', '{}'); insert into t_log(step,ok) values ('NEG dest hub early receive', false);
  exception when others then insert into t_log(step,ok,detail) values ('NEG dest hub early receive refused', true, sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', HB1, 'role','authenticated')::text, true);
  s := public.shipment_action(sid, 'hub_receive', '{"package_count":9,"condition":"good"}', 'picked_up');
  insert into t_log(step,ok,detail) values ('hub1: received 9/10, integrity flag set', s.status='at_origin_hub' and s.integrity_flag, s.status::text);
  s := public.shipment_action(sid, 'hub_dispatch', '{"package_count":10}', 'at_origin_hub');
  insert into t_log(step,ok,detail) values ('hub1: dispatched', s.status='dispatched', s.status::text);
  perform set_config('request.jwt.claims', json_build_object('sub', D2, 'role','authenticated')::text, true);
  s := public.shipment_action(sid, 'start_transit', '{}', 'dispatched');
  perform public.shipment_action(sid, 'report_delay', '{"reason":"Heavy rain on NH44"}');
  insert into t_log(step,ok,detail) values ('driver2: in transit + delay', s.status='in_transit', s.status::text);
  perform set_config('request.jwt.claims', json_build_object('sub', HB2, 'role','authenticated')::text, true);
  s := public.shipment_action(sid, 'hub_receive', '{"package_count":10}', 'in_transit');
  insert into t_log(step,ok,detail) values ('hub2: received at destination', s.status='at_destination_hub', s.status::text);
  perform set_config('request.jwt.claims', json_build_object('sub', COO, 'role','authenticated')::text, true);
  perform public.shipment_action(sid, 'assign_leg', jsonb_build_object('leg_type','last_mile','partner_id',D3));
  perform set_config('request.jwt.claims', json_build_object('sub', D3, 'role','authenticated')::text, true);
  perform public.shipment_action(sid, 'accept_leg', '{}');
  s := public.shipment_action(sid, 'out_for_delivery', '{"package_count":10}', 'at_destination_hub');
  s := public.shipment_action(sid, 'deliver', '{"receiver_name":"Test Customer","package_count":10}', 'out_for_delivery');
  insert into t_log(step,ok,detail) values ('driver3: delivered', s.status='awaiting_receipt_confirmation', s.status::text);
  perform set_config('request.jwt.claims', json_build_object('sub', OTH, 'role','authenticated')::text, true);
  begin perform public.shipment_action(sid, 'confirm_receipt', '{}'); insert into t_log(step,ok) values ('NEG other customer confirms', false);
  exception when others then insert into t_log(step,ok,detail) values ('NEG other customer refused', true, sqlerrm); end;
  perform set_config('request.jwt.claims', json_build_object('sub', CUS, 'role','authenticated')::text, true);
  s := public.shipment_action(sid, 'confirm_receipt', '{}', 'awaiting_receipt_confirmation');
  insert into t_log(step,ok,detail) values ('customer: receipt confirmed', s.status='delivered', s.status::text);
  begin perform public.shipment_action(sid, 'pickup', '{}'); insert into t_log(step,ok) values ('NEG pickup after delivery', false);
  exception when others then insert into t_log(step,ok,detail) values ('NEG impossible transition refused', true, sqlerrm); end;
  begin update tracking_events set message='x' where shipment_id=sid; insert into t_log(step,ok) values ('NEG edit history', false);
  exception when others then insert into t_log(step,ok,detail) values ('NEG edit history refused', true, sqlerrm); end;
end $$;
select step, ok, detail from t_log order by n;

-- ---------------------------------------------------------------- 3. what each person can read (RLS)
create temp table t_vis (who text, shipments int, events int, custody int, audit int);
grant all on t_vis to authenticated;
do $$
declare r record;
begin
  for r in select * from (values ('admin','11111111-0000-0000-0000-000000000002'),('coord','11111111-0000-0000-0000-000000000003'),
     ('seller','11111111-0000-0000-0000-000000000004'),('hub BLR','11111111-0000-0000-0000-000000000005'),
     ('driver1','11111111-0000-0000-0000-000000000007'),('customer','11111111-0000-0000-0000-000000000010'),
     ('other customer','11111111-0000-0000-0000-000000000011')) t(who, uid) loop
    perform set_config('request.jwt.claims', json_build_object('sub', r.uid, 'role','authenticated')::text, true);
    set local role authenticated;
    insert into t_vis select r.who, (select count(*) from shipments), (select count(*) from tracking_events), (select count(*) from custody_handovers), (select count(*) from audit_logs);
    reset role;
  end loop;
end $$;
select * from t_vis;   -- expected: "other customer" sees 0 everywhere; only admin sees audit rows

-- ---------------------------------------------------------------- 4. clean up
begin;
alter table public.tracking_events disable trigger tracking_events_immutable;
alter table public.custody_handovers disable trigger custody_handovers_immutable;
alter table public.audit_logs disable trigger audit_logs_immutable;
delete from public.notification_outbox where shipment_id in (select id from public.shipments where seller_id = '11111111-0000-0000-0000-000000000004');
delete from public.shipments where seller_id = '11111111-0000-0000-0000-000000000004';
delete from public.audit_logs where actor_id::text like '11111111-%' or entity_id like '11111111-%' or details::text like '%quadtrack.test%';
update public.hubs set operator_id = null where operator_id::text like '11111111-%';
delete from auth.users where email like '%@quadtrack.test';
alter table public.tracking_events enable trigger tracking_events_immutable;
alter table public.custody_handovers enable trigger custody_handovers_immutable;
alter table public.audit_logs enable trigger audit_logs_immutable;
commit;
