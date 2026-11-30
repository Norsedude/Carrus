-- Driver documents on the renter's profile (Milestone C): one driver's license
-- and one proof of insurance per account (guests have a password-less account
-- too). They count for every reservation, so renters upload them once. Files
-- live in the private renter-documents bucket under profiles/<user id>/ and are
-- only shown through short signed links made by the server.
--
-- Also: inbox messages for external-source reservations, and the last four
-- digits of the card used for them.

create table public.profile_documents (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('drivers_license', 'insurance')),
  storage_path text not null unique check (char_length(storage_path) between 3 and 300),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10000000),
  uploaded_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.profile_documents enable row level security;
grant select on public.profile_documents to authenticated;
grant all on public.profile_documents to service_role;
-- The owner and admins read the rows directly. Hosts see a renter's documents
-- only through the server, for their own reservations. Writes go through the
-- server (service role) only.
create policy "owners see their driver documents" on public.profile_documents for select to authenticated
  using (user_id = (select auth.uid()) or private.has_role('admin'));

-- --------------------------------------- inbox messages for external orders
alter table public.notifications
  add column external_order_id uuid references public.external_demo_orders (id) on delete cascade;
create index notifications_external_order_idx on public.notifications (external_order_id) where external_order_id is not null;

alter table public.external_demo_orders
  add column card_last4 text check (card_last4 is null or card_last4 ~ '^[0-9]{4}$');
