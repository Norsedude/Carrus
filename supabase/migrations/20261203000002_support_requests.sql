-- Customer support: messages sent from the "Need help?" chat form on the home
-- page. Only the server inserts (service role, after validation and rate
-- limiting). Customers can read their own requests; admins can read all.

create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  -- Human-friendly ticket number shown to the customer.
  ticket_number integer generated always as identity (start with 1001),
  -- Set when the sender was signed in; null for guests.
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  email text not null check (char_length(email) between 3 and 254 and email like '%_@_%'),
  topic text not null check (topic in ('booking', 'payment', 'listing', 'account', 'other')),
  message text not null check (char_length(message) between 10 and 2000),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  created_at timestamptz not null default now()
);
create unique index support_requests_ticket_idx on public.support_requests (ticket_number);
create index support_requests_status_idx on public.support_requests (status, created_at desc);
create index support_requests_user_idx on public.support_requests (user_id) where user_id is not null;

alter table public.support_requests enable row level security;
grant select on public.support_requests to authenticated;
grant all on public.support_requests to service_role;
create policy "read own or admin support requests" on public.support_requests for select to authenticated
  using (user_id = (select auth.uid()) or private.has_role('admin'));
