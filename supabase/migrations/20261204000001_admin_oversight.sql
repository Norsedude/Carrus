-- Admin oversight (HLR-A-01, HLR-A-02, HLR-A-03).
--
-- Gives administrators control over what is already on the marketplace, not
-- only over what is waiting for review:
--   * suspend or reinstate a verified partner (their listings leave search,
--     because search only shows verified partners)
--   * pause, republish or archive any listing
--   * suspend or reactivate a person's account (the app also blocks sign-in)
--   * grant or remove the administrator role
--   * move a support request between open, answered and closed
--
-- Each function checks the caller is a signed-in administrator, needs a reason
-- for anything that takes something away, writes the audit log, and tells the
-- affected person through their inbox. An administrator cannot suspend their
-- own account or remove their own administrator role.

create function private.require_admin() returns uuid
language plpgsql stable
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null or not private.has_role('admin') then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return uid;
end;
$$;
revoke execute on function private.require_admin() from public, anon;
grant execute on function private.require_admin() to authenticated;

create function private.require_reason(_reason text, _what text) returns text
language plpgsql immutable
set search_path = ''
as $$
declare
  r text := btrim(coalesce(_reason, ''));
begin
  if char_length(r) < 3 then
    raise exception 'Give a reason to %', _what using errcode = '22023';
  end if;
  return left(r, 300);
end;
$$;
revoke execute on function private.require_reason(text, text) from public, anon;
grant execute on function private.require_reason(text, text) to authenticated;

-- ------------------------------------------------------------ partners
create function public.admin_set_partner_status(_partner uuid, _status text, _reason text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_admin();
  p public.partners;
  r text;
begin
  if _status not in ('verified', 'suspended') then
    raise exception 'Choose suspend or reinstate' using errcode = '22023';
  end if;
  select * into p from public.partners where id = _partner for update;
  if not found then
    raise exception 'Partner not found' using errcode = 'P0002';
  end if;
  if _status = 'suspended' then
    if p.verification_status <> 'verified' then
      raise exception 'Only a verified partner can be suspended' using errcode = '22023';
    end if;
    r := private.require_reason(_reason, 'suspend this partner');
  else
    if p.verification_status <> 'suspended' then
      raise exception 'Only a suspended partner can be reinstated' using errcode = '22023';
    end if;
    r := nullif(left(btrim(coalesce(_reason, '')), 300), '');
  end if;

  update public.partners set verification_status = _status, updated_at = now() where id = p.id;
  insert into public.audit_events (actor_id, action, target_type, target_id, reason)
  values (uid, case when _status = 'suspended' then 'partner.suspended' else 'partner.reinstated' end,
          'partner', p.id::text, p.display_name || coalesce(': ' || r, ''));
  perform private.notify(p.owner_user_id, 'partner.' || _status,
    case when _status = 'suspended' then 'Your partner account is suspended' else 'Your partner account is reinstated' end,
    case when _status = 'suspended'
      then 'Your listings are hidden from search until a Carrus administrator reinstates the account. Reason: ' || r
      else 'Your published listings are visible in search again.' || coalesce(' Note: ' || r, '') end,
    '/join-the-fleet');
end;
$$;
revoke execute on function public.admin_set_partner_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_partner_status(uuid, text, text) to authenticated;

-- ------------------------------------------------------------ listings
create function public.admin_set_listing_status(_vehicle uuid, _status text, _reason text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_admin();
  v public.vehicles;
  owner uuid;
  r text;
  name text;
begin
  if _status not in ('published', 'paused', 'archived') then
    raise exception 'Choose republish, pause or archive' using errcode = '22023';
  end if;
  select * into v from public.vehicles where id = _vehicle for update;
  if not found then
    raise exception 'Listing not found' using errcode = 'P0002';
  end if;
  if v.lifecycle_status = _status then
    raise exception 'The listing is already %', _status using errcode = '22023';
  end if;
  if v.lifecycle_status = 'pending_review' then
    raise exception 'Approve or reject this listing from the review queue first' using errcode = '22023';
  end if;
  if _status = 'published' and v.approved_at is null then
    raise exception 'A listing that was never approved cannot be republished' using errcode = '22023';
  end if;
  r := case when _status = 'published' then nullif(left(btrim(coalesce(_reason, '')), 300), '')
            else private.require_reason(_reason, case when _status = 'paused' then 'pause this listing' else 'archive this listing' end) end;
  name := v.year || ' ' || v.make || ' ' || v.model || ' (' || v.public_code || ')';

  update public.vehicles set lifecycle_status = _status where id = v.id;
  insert into public.audit_events (actor_id, action, target_type, target_id, reason)
  values (uid, 'listing.' || case _status when 'published' then 'republished' else _status end,
          'vehicle', v.id::text, name || coalesce(': ' || r, ''));
  select p.owner_user_id into owner from public.partners p where p.id = v.partner_id;
  if owner is not null then
    perform private.notify(owner, 'listing.' || _status,
      'Your ' || v.year || ' ' || v.make || ' ' || v.model || ' listing was ' ||
        case _status when 'published' then 'republished' else _status end || ' by Carrus',
      coalesce('Reason: ' || r, 'It is visible in search again.'),
      '/partner');
  end if;
end;
$$;
revoke execute on function public.admin_set_listing_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_listing_status(uuid, text, text) to authenticated;

-- ------------------------------------------------------------ accounts
create function public.admin_set_account_status(_user uuid, _status text, _reason text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_admin();
  current_status text;
  r text;
begin
  if _status not in ('active', 'suspended') then
    raise exception 'Choose suspend or reactivate' using errcode = '22023';
  end if;
  if _user = uid then
    raise exception 'You cannot change the status of your own account' using errcode = '22023';
  end if;
  select account_status into current_status from public.profiles where id = _user for update;
  if not found then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;
  if current_status = _status then
    raise exception 'The account is already %', _status using errcode = '22023';
  end if;
  r := case when _status = 'suspended' then private.require_reason(_reason, 'suspend this account')
            else nullif(left(btrim(coalesce(_reason, '')), 300), '') end;

  update public.profiles set account_status = _status, updated_at = now() where id = _user;
  insert into public.audit_events (actor_id, action, target_type, target_id, reason)
  values (uid, case when _status = 'suspended' then 'account.suspended' else 'account.reactivated' end,
          'account', _user::text, r);
  if _status = 'active' then
    perform private.notify(_user, 'account.reactivated', 'Your Carrus account is active again',
      coalesce('Note from Carrus: ' || r, 'You can sign in and book again.'), '/account');
  end if;
end;
$$;
revoke execute on function public.admin_set_account_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_account_status(uuid, text, text) to authenticated;

create function public.admin_set_admin_role(_user uuid, _grant boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_admin();
begin
  if _user = uid then
    raise exception 'You cannot change your own administrator role' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = _user) then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;
  if _grant then
    insert into public.user_roles (user_id, role) values (_user, 'admin') on conflict do nothing;
  else
    delete from public.user_roles where user_id = _user and role = 'admin';
  end if;
  insert into public.audit_events (actor_id, action, target_type, target_id)
  values (uid, case when _grant then 'account.admin_granted' else 'account.admin_removed' end, 'account', _user::text);
end;
$$;
revoke execute on function public.admin_set_admin_role(uuid, boolean) from public, anon;
grant execute on function public.admin_set_admin_role(uuid, boolean) to authenticated;

-- ------------------------------------------------------------ support
create function public.admin_set_support_status(_request uuid, _status text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_admin();
  t int;
begin
  if _status not in ('open', 'answered', 'closed') then
    raise exception 'Choose open, answered or closed' using errcode = '22023';
  end if;
  update public.support_requests set status = _status where id = _request returning ticket_number into t;
  if not found then
    raise exception 'Support request not found' using errcode = 'P0002';
  end if;
  insert into public.audit_events (actor_id, action, target_type, target_id, reason)
  values (uid, 'support.' || _status, 'support_request', _request::text, 'Ticket #' || t);
end;
$$;
revoke execute on function public.admin_set_support_status(uuid, text) from public, anon;
grant execute on function public.admin_set_support_status(uuid, text) to authenticated;

-- ------------------------------------------------------- listing review
-- Same as the foundation version, and now also tells the partner the outcome
-- (and the reason when the listing is not approved) through their inbox.
create or replace function public.review_listing(_vehicle uuid, _approve boolean, _reason text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v public.vehicles;
  owner uuid;
begin
  if not private.has_role('admin') then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if not _approve and char_length(btrim(coalesce(_reason, ''))) < 3 then
    raise exception 'A reason is required to reject a listing' using errcode = '22023';
  end if;
  update public.vehicles
    set lifecycle_status = case when _approve then 'published' else 'draft' end,
        approved_at = case when _approve then now() else approved_at end
    where id = _vehicle and lifecycle_status = 'pending_review'
    returning * into v;
  if not found then
    raise exception 'Listing is not awaiting review' using errcode = 'P0002';
  end if;
  insert into public.audit_events (actor_id, action, target_type, target_id, reason)
  values (uid, case when _approve then 'listing.approved' else 'listing.rejected' end,
          'vehicle', _vehicle::text, _reason);
  select p.owner_user_id into owner from public.partners p where p.id = v.partner_id;
  if owner is not null then
    perform private.notify(owner, case when _approve then 'listing.approved' else 'listing.rejected' end,
      'Your ' || v.year || ' ' || v.make || ' ' || v.model || case when _approve then ' listing is live' else ' listing needs changes' end,
      case when _approve then 'It now appears in Carrus search. Share it, or edit it any time from your dashboard.'
           else 'It was returned to Draft. Reason: ' || left(btrim(_reason), 300) || ' Edit the listing and submit it again.' end,
      '/partner/vehicles/' || v.id || '/edit');
  end if;
end;
$$;
