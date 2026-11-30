-- Carrus Fleet (and partner-feed) reservations can be cancelled by their
-- customer, with the same policy as Carrus bookings (D-034): free until 24
-- hours before pickup, then one day's rate is kept. Payment is simulated, so
-- the refund is recorded on the order. Once the pickup time has passed the
-- reservation can no longer be cancelled.

alter table public.external_demo_orders
  add column cancelled_at timestamptz,
  add column cancellation_reason text check (cancellation_reason is null or char_length(cancellation_reason) <= 300),
  add column cancellation_fee_cents int check (cancellation_fee_cents is null or cancellation_fee_cents >= 0),
  add column refund_cents int check (refund_cents is null or refund_cents >= 0);

alter table public.external_demo_orders drop constraint if exists external_demo_orders_state_check;
alter table public.external_demo_orders
  add constraint external_demo_orders_state_check check (state in ('pending', 'confirmed', 'cancelled'));
-- Was: pending has no confirmed_at, confirmed has one. A cancelled order was confirmed first.
alter table public.external_demo_orders drop constraint if exists external_demo_orders_check1;
alter table public.external_demo_orders
  add constraint external_demo_orders_state_times check (
    (state = 'pending' and confirmed_at is null and cancelled_at is null)
    or (state = 'confirmed' and confirmed_at is not null and cancelled_at is null)
    or (state = 'cancelled' and confirmed_at is not null and cancelled_at is not null)
  );

-- Server-only, like cancel_booking: the app decides who the caller is (the
-- signed-in customer, or the guest whose browser made the order) and passes
-- the order's customer id; ownership and the state are re-checked here.
create function public.cancel_external_order(_order uuid, _actor uuid, _reason text default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  o public.external_demo_orders;
  daily int;
  fee int := 0;
  refund int;
  ref text;
  reason text := nullif(btrim(coalesce(_reason, '')), '');
begin
  select * into o from public.external_demo_orders where id = _order for update;
  if not found or o.customer_id <> _actor then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;
  if o.state = 'cancelled' then
    return jsonb_build_object('status', 'cancelled', 'refund_cents', coalesce(o.refund_cents, 0), 'fee_cents', coalesce(o.cancellation_fee_cents, 0), 'replay', true);
  end if;
  if o.state <> 'confirmed' or now() >= o.pickup_at then
    return jsonb_build_object('status', 'not_cancellable', 'state', o.state);
  end if;

  if now() > o.pickup_at - interval '24 hours' then
    daily := coalesce((o.listing_snapshot ->> 'dailyRateCents')::int, 0);
    fee := least(greatest(daily, 0), o.total_cents);
  end if;
  refund := greatest(o.total_cents - fee, 0);

  update public.external_demo_orders
    set state = 'cancelled', cancelled_at = now(), cancellation_reason = left(reason, 300),
        cancellation_fee_cents = fee, refund_cents = refund
    where id = o.id;
  insert into public.audit_events (actor_id, action, target_type, target_id, reason)
  values (_actor, 'external_order.cancelled_by_customer', 'external_order', o.id::text, left(reason, 300));

  ref := replace(coalesce(o.demo_reference, 'CX-' || upper(left(o.id::text, 8))), 'DEMO-', 'CX-');
  insert into public.notifications (user_id, external_order_id, kind, title, body, link)
  values (o.customer_id, o.id, 'booking.cancelled', 'You cancelled ' || ref,
    case when fee > 0
      then 'One day''s rate (' || to_char(fee / 100.0, 'FM999990.00') || ' USD) was kept because it was less than 24 hours before pickup. '
        || to_char(refund / 100.0, 'FM999990.00') || ' USD was refunded to your card (simulated).'
      else 'You were refunded ' || to_char(refund / 100.0, 'FM999990.00') || ' USD in full (simulated).' end,
    '/external/confirmation/' || o.id);
  return jsonb_build_object('status', 'cancelled', 'refund_cents', refund, 'fee_cents', fee);
end;
$$;
revoke execute on function public.cancel_external_order(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.cancel_external_order(uuid, uuid, text) to service_role;
