-- Every reservation has a conversation immediately, even with no messages.
-- Invoker security preserves underlying booking, partner and message RLS.
create view public.booking_conversations with (security_invoker = true) as
select b.id, b.reference, b.customer_id, b.partner_id, b.contact_name,
       b.vehicle_snapshot, b.state::text as state, b.pickup_at, b.return_at,
       b.returned_at, b.created_at,
       p.owner_user_id as host_id, p.display_name as host_name,
       m.body as last_message_body, m.sender_role as last_sender_role,
       m.created_at as last_message_at, coalesce(m.created_at, b.created_at) as updated_at,
       (select count(*) from public.notifications n where n.booking_id = b.id
          and n.user_id = b.customer_id and n.kind = 'booking.message' and n.read_at is null) as customer_unread,
       (select count(*) from public.notifications n where n.booking_id = b.id
          and n.user_id = p.owner_user_id and n.kind = 'booking.message' and n.read_at is null) as host_unread
from public.bookings b
join public.partners p on p.id = b.partner_id
left join lateral (
  select x.body, x.sender_role, x.created_at from public.booking_messages x
  where x.booking_id = b.id order by x.created_at desc, x.id desc limit 1
) m on true;
revoke all on public.booking_conversations from anon, authenticated;
grant select on public.booking_conversations to authenticated, service_role;

-- Lock the reservation before checking its state and send rate. Concurrent
-- requests cannot each pass the same count check or race a cancellation.
create or replace function public.send_booking_message(_actor uuid, _booking uuid, _body text)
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
  select * into b from public.bookings where id = _booking for update;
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
      left(msg, 300), '/inbox/' || b.id);
  else
    perform private.notify(b.customer_id, 'booking.message', 'Message from ' || coalesce(partner_name, 'your host') || ' about ' || b.reference,
      left(msg, 300), '/inbox/' || b.id);
  end if;

  return jsonb_build_object('id', m.id, 'role', role);
end;
$$;
revoke execute on function public.send_booking_message(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.send_booking_message(uuid, uuid, text) to service_role;


-- Existing inbox notices should open the standalone conversation too.
update public.notifications set link = '/inbox/' || booking_id
where kind = 'booking.message' and booking_id is not null;
