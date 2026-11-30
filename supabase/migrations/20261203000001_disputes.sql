-- F8 Disputes (US-C-08, HLR-A-02, FR-20; test cases TC-DS01 to TC-DS04).
--
-- After a return (F7), the customer can dispute one return fee within 7 days
-- of the return, giving a reason of at least 10 characters. The fee is put on
-- hold and every administrator is notified. An administrator compares the
-- pickup and return records and either reverses the fee (simulated refund) or
-- keeps it, with a reason. The decision, reason, administrator and time are
-- stored on the dispute and in the audit log, and the customer and partner
-- are notified.
--
-- A booking with an open dispute is shown as "Under review"; its state stays
-- 'completed' so nothing else that reads booking states changes.

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  -- Shown as #D-2001, #D-2002, ...: one more than the highest so far (set by
  -- file_dispute), so a reset test database numbers from #D-2001 again.
  reference text not null unique check (reference ~ '^D-[0-9]+$'),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  -- One dispute per fee, ever: a decided fee cannot be disputed again.
  charge_id uuid not null unique references public.booking_charges (id) on delete cascade,
  customer_id uuid not null references auth.users (id),
  reason text not null check (char_length(reason) between 10 and 1000),
  status text not null default 'under_review' check (status in ('under_review', 'resolved')),
  decision text check (decision in ('reverse', 'keep')),
  decision_reason text check (decision_reason is null or char_length(decision_reason) between 10 and 1000),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'resolved') = (decision is not null and decision_reason is not null and decided_by is not null and decided_at is not null))
);
create index disputes_booking_idx on public.disputes (booking_id);
create index disputes_open_idx on public.disputes (created_at) where status = 'under_review';

-- The window and minimum length live here and in src/server/disputes/rules.ts.
create function private.dispute_window_open(_returned_at timestamptz)
returns boolean
language sql stable
set search_path = ''
as $$
  select _returned_at is not null and now() <= _returned_at + interval '7 days'
$$;
revoke execute on function private.dispute_window_open(timestamptz) from public, anon, authenticated;

-- ------------------------------------------------------------ file a dispute
-- TC-DS01, TC-DS03, TC-DS04. Server-only, like the inspection functions: the
-- app authenticates the customer (signed in, or the guest who booked in this
-- browser) and passes their user id.
create function public.file_dispute(_actor uuid, _booking uuid, _charge_kind text, _reason text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  b public.bookings;
  c public.booking_charges;
  d public.disputes;
  r text := btrim(coalesce(_reason, ''));
  admin_id uuid;
begin
  select * into b from public.bookings where id = _booking for update;
  if not found or b.customer_id <> _actor then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;
  if b.state <> 'completed' or b.returned_at is null then
    raise exception 'Only a returned reservation can be disputed' using errcode = '22023';
  end if;
  if not private.dispute_window_open(b.returned_at) then
    raise exception 'The 7-day dispute window has ended' using errcode = '22023';
  end if;
  if char_length(r) < 10 then
    raise exception 'Enter a reason (at least 10 characters).' using errcode = '22023';
  end if;
  if char_length(r) > 1000 then
    raise exception 'Keep the reason under 1,000 characters.' using errcode = '22023';
  end if;
  select * into c from public.booking_charges where booking_id = _booking and kind = _charge_kind for update;
  if not found then
    raise exception 'Choose a fee to dispute' using errcode = '22023';
  end if;
  if c.status <> 'charged' or exists (select 1 from public.disputes x where x.charge_id = c.id) then
    raise exception 'This fee was already disputed' using errcode = '22023';
  end if;

  -- Serialize numbering so two disputes filed at once never get the same number.
  perform pg_advisory_xact_lock(hashtext('public.disputes.reference'));
  insert into public.disputes (reference, booking_id, charge_id, customer_id, reason)
  values ('D-' || (select coalesce(max(substring(x.reference from 3)::int), 2000) + 1 from public.disputes x),
          _booking, c.id, _actor, r)
  returning * into d;
  update public.booking_charges set status = 'on_hold', updated_at = now() where id = c.id;

  insert into public.audit_events (actor_id, action, target_type, target_id, reason)
  values (_actor, 'dispute.filed', 'dispute', d.id::text,
          d.reference || ' on ' || b.reference || ': ' || c.kind || ' fee ' || to_char(c.amount_cents / 100.0, 'FM999990.00') || ' USD');

  for admin_id in select user_id from public.user_roles where role = 'admin' loop
    perform private.notify(admin_id, 'dispute.filed', 'Dispute #' || d.reference || ' on ' || b.reference,
      'The customer disputes the ' || c.kind || ' fee of $' || to_char(c.amount_cents / 100.0, 'FM999990.00')
        || ': "' || left(r, 300) || '"',
      '/admin/disputes/' || d.id);
  end loop;
  perform private.notify(b.customer_id, 'dispute.filed', 'Dispute #' || d.reference || ' submitted',
    'Your dispute of the ' || c.kind || ' fee of $' || to_char(c.amount_cents / 100.0, 'FM999990.00')
      || ' on ' || b.reference || ' is under review. The fee is on hold until a Carrus administrator decides.',
    '/bookings/' || b.id || '/confirmation');

  return jsonb_build_object('id', d.id, 'reference', d.reference);
end;
$$;
revoke execute on function public.file_dispute(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.file_dispute(uuid, uuid, text, text) to service_role;

-- ---------------------------------------------------------- resolve a dispute
-- TC-DS02. Called by a signed-in administrator; the role is checked here.
create function public.resolve_dispute(_dispute uuid, _decision text, _reason text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  d public.disputes;
  b public.bookings;
  c public.booking_charges;
  pay public.payments;
  r text := btrim(coalesce(_reason, ''));
  owner uuid;
  amount text;
begin
  if (select auth.uid()) is null or not private.has_role('admin') then
    raise exception 'Only an administrator can resolve disputes' using errcode = '42501';
  end if;
  if _decision not in ('reverse', 'keep') then
    raise exception 'Choose Reverse charge or Keep charge' using errcode = '22023';
  end if;
  if char_length(r) < 10 then
    raise exception 'Enter a reason (at least 10 characters).' using errcode = '22023';
  end if;
  if char_length(r) > 1000 then
    raise exception 'Keep the reason under 1,000 characters.' using errcode = '22023';
  end if;
  select * into d from public.disputes where id = _dispute for update;
  if not found then
    raise exception 'Dispute not found' using errcode = 'P0002';
  end if;
  if d.status <> 'under_review' then
    raise exception 'This dispute was already resolved' using errcode = '22023';
  end if;
  select * into b from public.bookings where id = d.booking_id;
  select * into c from public.booking_charges where id = d.charge_id for update;
  amount := to_char(c.amount_cents / 100.0, 'FM999990.00');

  update public.booking_charges
  set status = case when _decision = 'reverse' then 'reversed' else 'charged' end, updated_at = now()
  where id = c.id;
  if _decision = 'reverse' then
    select * into pay from public.payments where booking_id = b.id and state = 'succeeded' order by created_at limit 1;
    if pay.id is not null then
      insert into public.payments (booking_id, attempt_id, provider, provider_ref, amount_cents, state, detail)
      values (b.id, pay.attempt_id, 'simulated', 'dispute_refund_' || d.id::text, c.amount_cents, 'refunded',
              'dispute ' || d.reference || ': ' || c.kind || ' fee reversed');
    end if;
  end if;
  update public.disputes
  set status = 'resolved', decision = _decision, decision_reason = r, decided_by = (select auth.uid()), decided_at = now()
  where id = d.id;

  insert into public.audit_events (actor_id, action, target_type, target_id, reason)
  values ((select auth.uid()), 'dispute.' || case when _decision = 'reverse' then 'reversed' else 'kept' end,
          'dispute', d.id::text, d.reference || ': ' || r);

  perform private.notify(b.customer_id, 'dispute.resolved', 'Dispute #' || d.reference || ' resolved',
    case when _decision = 'reverse'
      then 'The ' || c.kind || ' fee of $' || amount || ' was reversed and refunded (simulated). Reason: ' || r
      else 'The ' || c.kind || ' fee of $' || amount || ' stays charged. Reason: ' || r end,
    '/bookings/' || b.id || '/confirmation');
  select p.owner_user_id into owner from public.partners p where p.id = b.partner_id;
  if owner is not null then
    perform private.notify(owner, 'dispute.resolved', 'Dispute #' || d.reference || ' on ' || b.reference || ' resolved',
      case when _decision = 'reverse'
        then 'The ' || c.kind || ' fee of $' || amount || ' was reversed. Reason: ' || r
        else 'The ' || c.kind || ' fee of $' || amount || ' was kept. Reason: ' || r end,
      '/partner/reservations/' || b.id);
  end if;

  return jsonb_build_object('reference', d.reference, 'decision', _decision);
end;
$$;
revoke execute on function public.resolve_dispute(uuid, text, text) from public, anon;
grant execute on function public.resolve_dispute(uuid, text, text) to authenticated, service_role;

-- ------------------------------------------------------------------- RLS
alter table public.disputes enable row level security;
revoke all on public.disputes from anon, authenticated;
grant select on public.disputes to authenticated;
grant all on public.disputes to service_role;
-- Same parties as the booking: its customer, its partner and admins.
create policy "booking parties and admin see disputes" on public.disputes for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
