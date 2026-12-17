-- QUADTRACK — 0006 references to the person who reviewed / assigned something clear themselves
-- when that account is deleted. People who appear in journey history (tracking events, custody,
-- audit) cannot be deleted: suspend them instead, so the history stays complete.
alter table public.user_roles drop constraint user_roles_assigned_by_fkey,
  add constraint user_roles_assigned_by_fkey foreign key (assigned_by) references public.profiles (id) on delete set null;
alter table public.sellers drop constraint sellers_reviewed_by_fkey,
  add constraint sellers_reviewed_by_fkey foreign key (reviewed_by) references public.profiles (id) on delete set null;
alter table public.delivery_partners drop constraint delivery_partners_reviewed_by_fkey,
  add constraint delivery_partners_reviewed_by_fkey foreign key (reviewed_by) references public.profiles (id) on delete set null;
alter table public.shipments drop constraint shipments_approved_by_fkey,
  add constraint shipments_approved_by_fkey foreign key (approved_by) references public.profiles (id) on delete set null;
alter table public.shipments drop constraint shipments_current_custodian_id_fkey,
  add constraint shipments_current_custodian_id_fkey foreign key (current_custodian_id) references public.profiles (id) on delete set null;
alter table public.shipment_route_legs drop constraint shipment_route_legs_assigned_by_fkey,
  add constraint shipment_route_legs_assigned_by_fkey foreign key (assigned_by) references public.profiles (id) on delete set null;
alter table public.app_settings drop constraint app_settings_updated_by_fkey,
  add constraint app_settings_updated_by_fkey foreign key (updated_by) references public.profiles (id) on delete set null;
