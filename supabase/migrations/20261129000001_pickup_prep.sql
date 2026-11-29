-- Pickup preparation (Milestone C): host pickup instructions, a rental
-- agreement the renter signs, renter documents (driver's license and proof of
-- insurance) in a private bucket, and notifications linked to their booking so
-- guests (no session) can see an inbox for the bookings made in their browser.

-- ------------------------------------------------------- pickup instructions
alter table public.vehicles
  add column pickup_instructions text
    check (pickup_instructions is null or char_length(pickup_instructions) <= 1000);

-- ------------------------------------------- notifications linked to bookings
alter table public.notifications
  add column booking_id uuid references public.bookings (id) on delete cascade;
create index notifications_booking_idx on public.notifications (booking_id) where booking_id is not null;

-- Every booking notification links to /bookings/<id>/..., /trips/<id> or
-- /partner/reservations/<id>; fill booking_id from that link so existing
-- functions do not need to change.
create function private.notification_booking_from_link()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  found_id uuid;
begin
  if new.booking_id is null and new.link is not null then
    found_id := substring(new.link from '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})')::uuid;
    if found_id is not null and exists (select 1 from public.bookings where id = found_id) then
      new.booking_id := found_id;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function private.notification_booking_from_link() from public, anon, authenticated;

create trigger notifications_booking_link
  before insert on public.notifications
  for each row execute function private.notification_booking_from_link();

update public.notifications n
set booking_id = b.id
from public.bookings b
where n.booking_id is null
  and n.link is not null
  and b.id = substring(n.link from '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})')::uuid;

-- --------------------------------------------------------- rental agreement
create table public.rental_agreements (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  version text not null check (char_length(version) between 1 and 40),
  signer_name text not null check (char_length(signer_name) between 2 and 80),
  signed_by uuid not null references auth.users (id) on delete cascade,
  signed_at timestamptz not null default now()
);
alter table public.rental_agreements enable row level security;
grant select on public.rental_agreements to authenticated;
grant all on public.rental_agreements to service_role;
create policy "booking parties see the agreement" on public.rental_agreements for select to authenticated
  using (exists (
    select 1 from public.bookings b
    where b.id = booking_id
      and (b.customer_id = (select auth.uid()) or private.owns_partner(b.partner_id) or private.has_role('admin'))
  ));

-- --------------------------------------------------------- renter documents
create table public.renter_documents (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind text not null check (kind in ('drivers_license', 'insurance')),
  storage_path text not null unique check (char_length(storage_path) between 3 and 300),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10000000),
  uploaded_by uuid not null references auth.users (id) on delete cascade,
  uploaded_at timestamptz not null default now(),
  unique (booking_id, kind)
);
alter table public.renter_documents enable row level security;
grant select on public.renter_documents to authenticated;
grant all on public.renter_documents to service_role;
create policy "booking parties see renter documents" on public.renter_documents for select to authenticated
  using (exists (
    select 1 from public.bookings b
    where b.id = booking_id
      and (b.customer_id = (select auth.uid()) or private.owns_partner(b.partner_id) or private.has_role('admin'))
  ));

-- Private bucket with no storage.objects policies: only the server (service
-- role) reads and writes it, and files are shown through short signed links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('renter-documents', 'renter-documents', false, 10000000, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;
