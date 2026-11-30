-- F7 Return assessment and fees (US-P-05, US-P-07; test cases TC-RA01 to TC-RA04).
--
-- The partner records exterior damage, fuel level and cleanliness at return
-- with one photo per category. The record is compared with the pickup check
-- and the fee policy shown before checkout is applied:
--   * fuel: $20.00 for each quarter tank below the level recorded at pickup
--   * cleaning: $50.00 only if returned Dirty (Light dirt is normal wear) and
--     the car was not already Dirty at pickup
--   * damage: flagged, never priced automatically (src/server/pricing/pricing.ts)
-- Saving completes the reservation, charges any fees (simulated payment), and
-- notifies the customer in the same transaction.
-- Each fee is a row in booking_charges so a dispute (F8) can hold or reverse it.

alter table public.bookings add column returned_at timestamptz;

-- ------------------------------------------------------------ return fees
create table public.booking_charges (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind text not null check (kind in ('fuel', 'cleaning')),
  amount_cents int not null check (amount_cents > 0),
  reason text not null check (char_length(reason) between 1 and 300),
  -- charged: collected; on_hold: disputed, awaiting review; reversed: refunded (F8)
  status text not null default 'charged' check (status in ('charged', 'on_hold', 'reversed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (booking_id, kind)
);
create index booking_charges_booking_idx on public.booking_charges (booking_id);

-- Fees are fixed here and mirrored in src/server/inspections/fees.ts (the
-- unit-tested copy the pages use to explain them). Keep both in step.
create function private.fuel_quarters(_level text)
returns int
language sql immutable
set search_path = ''
as $$
  select case _level when 'Full' then 4 when '3/4' then 3 when '1/2' then 2 when '1/4' then 1 when 'Empty' then 0 end
$$;
revoke execute on function private.fuel_quarters(text) from public, anon, authenticated;

-- -------------------------------------------------------------- function

-- TC-RA01 to TC-RA04. Server-only, like record_pickup_inspection: the app
-- authenticates the partner, validates and uploads the three photos, then
-- calls this with the partner's user id. Ownership, the booking state, the
-- pickup record and every photo are re-checked here in one transaction.
create function public.record_return_inspection(
  _actor uuid,
  _booking uuid,
  _exterior_damage text,
  _fuel_level text,
  _cleanliness text,
  _photos jsonb
) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  b public.bookings;
  pickup public.inspections;
  pay public.payments;
  insp uuid;
  photo jsonb;
  missing text[];
  quarters int;
  fuel_fee int := 0;
  cleaning_fee int := 0;
  fees int;
  changes text[] := '{}';
  body text;
begin
  select * into b from public.bookings where id = _booking for update;
  if not found or not exists (
    select 1 from public.partners p
    where p.id = b.partner_id and p.owner_user_id = _actor and p.verification_status = 'verified'
  ) then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;
  if b.state <> 'active' then
    raise exception 'Only an active reservation can be returned' using errcode = '22023';
  end if;
  select * into pickup from public.inspections where booking_id = _booking and stage = 'pickup';
  if not found then
    raise exception 'The pickup condition check is missing' using errcode = '22023';
  end if;

  if jsonb_typeof(_photos) is distinct from 'array' then
    raise exception 'Add a photo for each category' using errcode = '22023';
  end if;
  select array_agg(c) into missing
  from unnest(array['exterior', 'fuel_gauge', 'interior']) as c
  where not exists (select 1 from jsonb_array_elements(_photos) x where x ->> 'category' = c);
  if missing is not null or jsonb_array_length(_photos) <> 3 then
    raise exception 'Add a photo for each category' using errcode = '22023';
  end if;
  for photo in select value from jsonb_array_elements(_photos) loop
    if coalesce(photo ->> 'path', '') not like _booking::text || '/return/%'
       or not exists (select 1 from storage.objects o
                      where o.bucket_id = 'inspection-photos' and o.name = photo ->> 'path') then
      raise exception 'Photo upload not found' using errcode = '22023';
    end if;
  end loop;

  insert into public.inspections
    (booking_id, stage, performed_by, performed_role, exterior_damage, fuel_level, cleanliness)
  values (_booking, 'return', _actor, 'partner', _exterior_damage, _fuel_level, _cleanliness)
  returning id into insp;
  insert into public.inspection_photos (inspection_id, category, storage_path, content_type, size_bytes)
  select insp, x ->> 'category', x ->> 'path', x ->> 'contentType', (x ->> 'sizeBytes')::int
  from jsonb_array_elements(_photos) x;

  -- Differences from the pickup record (shown to both sides and in the notice).
  if pickup.exterior_damage <> _exterior_damage then
    changes := changes || ('Exterior damage ' || pickup.exterior_damage || ' to ' || _exterior_damage);
  end if;
  if pickup.fuel_level <> _fuel_level then
    changes := changes || ('Fuel level ' || pickup.fuel_level || ' to ' || _fuel_level);
  end if;
  if pickup.cleanliness <> _cleanliness then
    changes := changes || ('Cleanliness ' || pickup.cleanliness || ' to ' || _cleanliness);
  end if;

  quarters := greatest(private.fuel_quarters(pickup.fuel_level) - private.fuel_quarters(_fuel_level), 0);
  fuel_fee := quarters * 2000;
  if _cleanliness = 'Dirty' and pickup.cleanliness <> 'Dirty' then
    cleaning_fee := 5000;
  end if;
  fees := fuel_fee + cleaning_fee;

  if fuel_fee > 0 then
    insert into public.booking_charges (booking_id, kind, amount_cents, reason)
    values (_booking, 'fuel', fuel_fee,
      'Fuel level ' || pickup.fuel_level || ' at pickup, ' || _fuel_level || ' at return: '
        || quarters || ' quarter ' || case when quarters = 1 then 'tank' else 'tanks' end || ' × $20.00');
  end if;
  if cleaning_fee > 0 then
    insert into public.booking_charges (booking_id, kind, amount_cents, reason)
    values (_booking, 'cleaning', cleaning_fee, 'Returned Dirty (' || pickup.cleanliness || ' at pickup)');
  end if;
  if fees > 0 then
    select * into pay from public.payments where booking_id = _booking and state = 'succeeded' order by created_at limit 1;
    if pay.id is not null then
      insert into public.payments (booking_id, attempt_id, provider, provider_ref, amount_cents, state, detail)
      values (_booking, pay.attempt_id, 'simulated', 'return_fees_' || _booking::text, fees, 'succeeded', 'return fees (fuel and cleaning)');
    end if;
  end if;

  update public.bookings set state = 'completed', returned_at = now(), updated_at = now() where id = _booking;
  -- The car is back: release any remaining reserved time for other renters.
  update public.occupancy set active = false where booking_id = _booking and active;
  insert into public.audit_events (actor_id, action, target_type, target_id, reason)
  values (_actor, case when fees > 0 then 'booking.returned_with_fees' else 'booking.returned' end,
          'booking', _booking::text,
          case when fees > 0 then 'fees ' || to_char(fees / 100.0, 'FM999990.00') || ' USD' end);

  body := case when fees = 0
    then 'No additional charges.'
    else 'Return fees of $' || to_char(fees / 100.0, 'FM999990.00') || ' were applied ('
      || concat_ws(', ',
           case when fuel_fee > 0 then 'fuel $' || to_char(fuel_fee / 100.0, 'FM999990.00') end,
           case when cleaning_fee > 0 then 'cleaning $' || to_char(cleaning_fee / 100.0, 'FM999990.00') end)
      || '). See the return photos on your trip page. You can dispute a fee within 7 days.'
  end;
  if array_length(changes, 1) > 0 then
    body := body || ' Changes since pickup: ' || array_to_string(changes, '; ') || '.';
  end if;
  perform private.notify(b.customer_id, 'booking.returned', 'Trip ' || b.reference || ' is complete', body,
    '/bookings/' || b.id || '/confirmation');

  return jsonb_build_object('fuel_cents', fuel_fee, 'cleaning_cents', cleaning_fee, 'fees_cents', fees,
                            'changes', to_jsonb(changes));
end;
$$;
revoke execute on function public.record_return_inspection(uuid, uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_return_inspection(uuid, uuid, text, text, text, jsonb) to service_role;

-- ------------------------------------------------------------------- RLS
alter table public.booking_charges enable row level security;
revoke all on public.booking_charges from anon, authenticated;
grant select on public.booking_charges to authenticated;
grant all on public.booking_charges to service_role;
-- Same parties as the booking: its customer, its partner and admins.
create policy "booking parties and admin see charges" on public.booking_charges for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
