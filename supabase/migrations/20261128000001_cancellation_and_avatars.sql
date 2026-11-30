-- Milestone C (part 1): cancellation with refunds, and profile photos.

-- ------------------------------------------------------------ cancellation
-- Policy (D-034, default for Q-04, easy to change here and in
-- src/server/booking/cancellation.ts):
--   * customer cancels 24 hours or more before pickup (inclusive): full refund
--   * customer cancels less than 24 hours before pickup: one day's rate is kept
--   * a pending request (not yet approved) can always be withdrawn for free
--   * partner or admin cancels: full refund
alter table public.bookings add column cancelled_at timestamptz;
alter table public.bookings add column cancelled_by text
  check (cancelled_by is null or cancelled_by in ('customer', 'partner', 'admin'));
alter table public.bookings add column cancellation_reason text
  check (cancellation_reason is null or char_length(cancellation_reason) <= 300);
alter table public.bookings add column cancellation_fee_cents int
  check (cancellation_fee_cents is null or cancellation_fee_cents >= 0);
alter table public.bookings add column refund_cents int
  check (refund_cents is null or refund_cents >= 0);

-- Server-only: the app checks who the caller is (session or guest access)
-- and passes the actor and role; this function enforces the rules and does
-- every change in one transaction.
create function public.cancel_booking(_booking uuid, _actor uuid, _role text, _reason text default null)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  b public.bookings;
  pay public.payments;
  owner uuid;
  daily int;
  fee int := 0;
  refund int;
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
    daily := coalesce((b.price_snapshot ->> 'dailyRateCents')::int, 0);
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
revoke execute on function public.cancel_booking(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.cancel_booking(uuid, uuid, text, text) to service_role;

-- ---------------------------------------------------------- profile photos
alter table public.profiles add column avatar_url text
  check (avatar_url is null or (char_length(avatar_url) <= 500
    and (avatar_url like 'https://%' or avatar_url like 'http://127.0.0.1%' or avatar_url like 'http://localhost%')));

-- Public bucket: avatars appear in the header. Writes go through the server,
-- which checks the signed-in user, file type (by content) and size first.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2000000, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
