-- Administrators can permanently delete a support request, for example spam,
-- abusive text or a test message sent through the "Need help?" chat.
--
-- The row, with the sender's name, email and message, is removed for good;
-- there is no undo. The audit log keeps only that ticket #N was deleted, by
-- which administrator and, if one was given, why. It never copies the message.

create function public.admin_delete_support_request(_request uuid, _reason text default null)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_admin();
  t int;
  r text := nullif(left(btrim(coalesce(_reason, '')), 300), '');
begin
  delete from public.support_requests where id = _request returning ticket_number into t;
  if not found then
    raise exception 'Support request not found' using errcode = 'P0002';
  end if;
  insert into public.audit_events (actor_id, action, target_type, target_id, reason)
  values (uid, 'support.deleted', 'support_request', _request::text, 'Ticket #' || t || coalesce(': ' || r, ''));
  return t;
end;
$$;
revoke execute on function public.admin_delete_support_request(uuid, text) from public, anon;
grant execute on function public.admin_delete_support_request(uuid, text) to authenticated;
