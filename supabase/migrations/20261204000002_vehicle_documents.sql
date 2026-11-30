-- Listing documents (HLR-A-01): a partner attaches the vehicle's registration,
-- proof of insurance and any other paperwork when listing it, so the
-- administrator who reviews the listing can check the car is real and covered.
--
-- Private: only the listing's partner and administrators can see the rows, and
-- the files are served through short signed links made by the server. Only the
-- server writes (service role, after checking the partner owns the listing).

create table public.vehicle_documents (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  kind text not null check (kind in ('registration', 'insurance', 'other')),
  file_name text not null check (char_length(file_name) between 1 and 120),
  storage_path text not null unique check (char_length(storage_path) between 3 and 300),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10000000),
  uploaded_by uuid not null references auth.users (id) on delete cascade,
  uploaded_at timestamptz not null default now()
);
create index vehicle_documents_vehicle_idx on public.vehicle_documents (vehicle_id);

alter table public.vehicle_documents enable row level security;
grant select on public.vehicle_documents to authenticated;
grant all on public.vehicle_documents to service_role;
create policy "listing owner or admin sees vehicle documents" on public.vehicle_documents for select to authenticated
  using (exists (
    select 1 from public.vehicles v
    where v.id = vehicle_id and (private.owns_partner(v.partner_id) or private.has_role('admin'))
  ));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vehicle-documents', 'vehicle-documents', false, 10000000, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;
