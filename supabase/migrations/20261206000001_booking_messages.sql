-- Chat between a customer and their host (an individual owner or a fleet
-- company), one conversation per reservation.
--
-- Messages are written only through send_booking_message, a server-only
-- function: the app authenticates the sender first (a signed-in customer or
-- partner, or the guest who booked in this browser) and passes their user id,
-- like the inspection and dispute functions. The function works out whether
-- the sender is the reservation's customer or its partner, saves the message
-- and puts a notice in the other side's inbox. The reservation's customer, its
-- partner and administrators can read the conversation.

create table public.booking_messages (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  sender_role text not null check (sender_role in ('customer', 'partner')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index booking_messages_booking_idx on public.booking_messages (booking_id, created_at);

-- Conversations stay open while the reservation is live and for 30 days after
-- it ends (to sort out a return or a fee), and close for reservations that
-- never went ahead.
create function private.chat_open(b public.bookings)
returns boolean
language sql stable
set search_path = ''
as $$
  select b.state in ('pending_partner', 'confirmed', 'ready_for_pickup', 'active')
      or (b.state = 'completed' and coalesce(b.returned_at, b.return_at) > now() - interval '30 days')
$$;
revoke execute on function private.chat_open(public.bookings) from public, anon, authenticated;

create function public.send_booking_message(_actor uuid, _booking uuid, _body text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  b public.bookings;
  owner uuid;
  partner_name text;
  role text;
  msg text := btrim(coalesce(_body, ''));
  m public.booking_messages;
  sender_name text;
begin
  select * into b from public.bookings where id = _booking;
  if not found then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;
  select p.owner_user_id, p.display_name into owner, partner_name from public.partners p where p.id = b.partner_id;
  if _actor = b.customer_id then
    role := 'customer';
  elsif owner is not null and _actor = owner then
    role := 'partner';
  else
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;
  if not private.chat_open(b) then
    raise exception 'Messaging is closed for this reservation' using errcode = '22023';
  end if;
  if char_length(msg) = 0 then
    raise exception 'Write a message first.' using errcode = '22023';
  end if;
  if char_length(msg) > 2000 then
    raise exception 'Keep messages under 2,000 characters.' using errcode = '22023';
  end if;
  -- A light flood guard: at most 20 messages per person per reservation in 10 minutes.
  if (select count(*) from public.booking_messages x
      where x.booking_id = _booking and x.sender_id = _actor and x.created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'You are sending messages too quickly. Wait a few minutes.' using errcode = '22023';
  end if;

  insert into public.booking_messages (booking_id, sender_id, sender_role, body)
  values (_booking, _actor, role, msg)
  returning * into m;

  if role = 'customer' then
    sender_name := coalesce(nullif(split_part(btrim(b.contact_name), ' ', 1), ''), 'Your renter');
    perform private.notify(owner, 'booking.message', 'Message from ' || sender_name || ' about ' || b.reference,
      left(msg, 300), '/partner/reservations/' || b.id || '#messages');
  else
    perform private.notify(b.customer_id, 'booking.message', 'Message from ' || coalesce(partner_name, 'your host') || ' about ' || b.reference,
      left(msg, 300), '/bookings/' || b.id || '/confirmation#messages');
  end if;

  return jsonb_build_object('id', m.id, 'role', role);
end;
$$;
revoke execute on function public.send_booking_message(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.send_booking_message(uuid, uuid, text) to service_role;

alter table public.booking_messages enable row level security;
revoke all on public.booking_messages from anon, authenticated;
grant select on public.booking_messages to authenticated;
grant all on public.booking_messages to service_role;
-- Same people who can see the reservation: its customer, its partner, admins.
create policy "booking parties and admin read messages" on public.booking_messages for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
