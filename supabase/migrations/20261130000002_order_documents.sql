-- Driver documents attached to a reservation made through an external source
-- (Carrus Fleet orders), like renter_documents already are for Carrus
-- bookings. Guests submit their license and insurance at checkout; those
-- files belong to that reservation only, never to an account profile (a guest
-- email can match a real account, which must not have its profile changed by
-- someone who merely typed its address).

alter table public.renter_documents alter column booking_id drop not null;
alter table public.renter_documents
  add column external_order_id uuid references public.external_demo_orders (id) on delete cascade;
alter table public.renter_documents
  add constraint renter_documents_one_reservation check ((booking_id is null) <> (external_order_id is null));
create unique index renter_documents_order_kind on public.renter_documents (external_order_id, kind) where external_order_id is not null;

create policy "order customers see their reservation documents" on public.renter_documents for select to authenticated
  using (
    external_order_id is not null
    and (
      private.has_role('admin')
      or exists (select 1 from public.external_demo_orders o where o.id = external_order_id and o.customer_id = (select auth.uid()))
    )
  );
