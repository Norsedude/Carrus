-- Money beyond $21 million (2^31 cents). Totals, payments and refunds were
-- 32-bit integers, so booking a listing priced at, say, $9,999,999.00 a day
-- for four days ($40,000,056.00) failed when its quote was saved. Every column
-- that holds a trip total, payment or refund is now a 64-bit bigint, and the
-- two cancellation functions keep refunds in bigint variables. Daily rates
-- stay int: the listing form caps them at $10,000,000.00 a day.

alter table public.quotes alter column total_cents type bigint;
alter table public.bookings
  alter column total_cents type bigint,
  alter column cancellation_fee_cents type bigint,
  alter column refund_cents type bigint;
alter table public.payments alter column amount_cents type bigint;
alter table public.external_demo_orders
  alter column total_cents type bigint,
  alter column cancellation_fee_cents type bigint,
  alter column refund_cents type bigint;

-- Same functions as before; only the money variables are now bigint.
create or replace function public.cancel_booking(_booking uuid, _actor uuid, _role text, _reason text default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  b public.bookings;
  pay public.payments;
  owner uuid;
  daily bigint;
  fee bigint := 0;
  refund bigint;
  free_cutoff timestamptz;
begin
  if _role not in ('customer', 'partner', 'admin') then
    raise exception 'Unknown role' using errcode = '22023';
  end if;
  select * into b from public.bookings where id = _booking for update;
  if not found then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;
  select owner_user_id into owner from public.partners where id = b.partner_id;
  if (_role = 'customer' and b.customer_id <> _actor) or (_role = 'partner' and owner is distinct from _actor) then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;
  if b.state = 'cancelled' then
    return jsonb_build_object('status', 'cancelled', 'refund_cents', coalesce(b.refund_cents, 0), 'fee_cents', coalesce(b.cancellation_fee_cents, 0), 'replay', true);
  end if;
  if b.state not in ('pending_partner', 'confirmed', 'ready_for_pickup') then
    return jsonb_build_object('status', 'not_cancellable', 'state', b.state);
  end if;
  if _role = 'partner' and char_length(btrim(coalesce(_reason, ''))) < 3 then
    raise exception 'A reason is required when the partner cancels' using errcode = '22023';
  end if;

  free_cutoff := b.pickup_at - interval '24 hours';
  if _role = 'customer' and b.state <> 'pending_partner' and now() > free_cutoff then
    daily := coalesce((b.price_snapshot ->> 'dailyRateCents')::bigint, 0);
    fee := least(greatest(daily, 0), b.total_cents);
  end if;

  perform pg_advisory_xact_lock(hashtext('carrus.vehicle:' || b.vehicle_id::text));
  select * into pay from public.payments where booking_id = b.id and state = 'succeeded' order by created_at limit 1;
  refund := case when pay.id is null then 0 else greatest(pay.amount_cents - fee, 0) end;

  update public.bookings
    set state = 'cancelled', cancelled_at = now(), cancelled_by = _role,
        cancellation_reason = nullif(btrim(coalesce(_reason, '')), ''),
        cancellation_fee_cents = fee, refund_cents = refund, updated_at = now()
    where id = b.id;
  update public.occupancy set active = false where booking_id = b.id and active;
  if refund > 0 then
    insert into public.payments (booking_id, attempt_id, provider, provider_ref, amount_cents, state, detail)
    values (b.id, pay.attempt_id, 'simulated', 'refund_' || b.id::text, refund, 'refunded',
            case when fee > 0 then 'cancellation refund less one day''s rate' else 'cancellation refund' end);
  end if;
  insert into public.audit_events (actor_id, action, target_type, target_id, reason)
  values (_actor, 'booking.cancelled_by_' || _role, 'booking', b.id::text, _reason);

  if _role <> 'customer' then
    perform private.notify(b.customer_id, 'booking.cancelled', 'Reservation cancelled: ' || b.reference,
      'The ' || case when _role = 'partner' then 'host' else 'Carrus team' end || ' cancelled this reservation'
        || coalesce(': ' || nullif(btrim(coalesce(_reason, '')), ''), '.') || ' Your simulated payment was refunded in full.',
      '/bookings/' || b.id || '/confirmation');
  else
    perform private.notify(b.customer_id, 'booking.cancelled', 'You cancelled ' || b.reference,
      case when fee > 0 then 'One day''s rate was kept because it was less than 24 hours before pickup. The rest was refunded (simulated).'
           else 'You were refunded in full (simulated).' end,
      '/bookings/' || b.id || '/confirmation');
  end if;
  if _role <> 'partner' and owner is not null then
    perform private.notify(owner, 'partner.cancelled', 'Reservation ' || b.reference || ' was cancelled',
      'The ' || case when _role = 'customer' then 'customer' else 'Carrus team' end || ' cancelled this reservation. The car is available again for those dates.',
      '/partner/reservations/' || b.id);
  end if;
  return jsonb_build_object('status', 'cancelled', 'refund_cents', refund, 'fee_cents', fee);
end;
$$;

create or replace function public.cancel_external_order(_order uuid, _actor uuid, _reason text default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  o public.external_demo_orders;
  daily bigint;
  fee bigint := 0;
  refund bigint;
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
    daily := coalesce((o.listing_snapshot ->> 'dailyRateCents')::bigint, 0);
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
