-- =====================================================================================================
-- Portal fixes from review round 3 of step 3 (design/PORTAL_PLAN.md). Owner decisions:
--   1. Only check_in opens a time entry. Admin corrections (direct insert/update, with a reason) must
--      leave the entry closed, so they can never reopen an ended assignment or race its termination.
--   2. check_out(entry_id, ...) closes exactly that entry, if it is the caller's and still open. A
--      retry for an entry that is already closed returns it unchanged and never touches another shift.
--   3. Visits are never deleted, only cancelled.
-- 0001 and 0002 are already on staging and are not edited.
-- =====================================================================================================

-- -----------------------------------------------------------------------------------------------------
-- 1. Admin corrections produce closed entries only
-- -----------------------------------------------------------------------------------------------------
-- Same guard as 0001, plus: on the correction path (no check_in / check_out / purge flag) the
-- resulting row must have check_out_at set. Open entries therefore exist only through check_in, which
-- holds the assignment lock (0002). The purge flag is set only by private.purge_old_locations (and
-- test fixtures as postgres); no client role can set it.
create or replace function private.time_entry_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  flag text := coalesce(current_setting('portal.rpc', true), '');
begin
  if coalesce(current_setting('portal.purge', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' and flag = 'check_in' then
    return new;
  end if;
  if tg_op = 'UPDATE' and flag = 'check_out' then
    return new;
  end if;
  if new.check_out_at is null then
    raise exception 'a correction must leave the time entry closed (set check_out_at); only check_in opens entries'
      using errcode = '23514';
  end if;
  if new.edit_reason is null or btrim(new.edit_reason) = '' then
    raise exception 'edit_reason is required for any change to a time entry' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and new.edit_reason is not distinct from old.edit_reason then
    raise exception 'give a new edit_reason for this change' using errcode = '23514';
  end if;
  new.edited_by := auth.uid();
  new.edited_at := now();
  return new;
end;
$$;

revoke execute on function private.time_entry_guard() from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 2. check_out by entry id, idempotent
-- -----------------------------------------------------------------------------------------------------
drop function public.check_out(numeric, numeric, numeric);

create function public.check_out(
  p_entry_id uuid,
  p_lat numeric default null,
  p_lng numeric default null,
  p_accuracy_m numeric default null
)
returns public.time_entries
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_entry public.time_entries;
begin
  if not private.is_active() then
    raise exception 'account inactive or session expired' using errcode = '42501';
  end if;
  perform private.check_location(p_lat, p_lng, p_accuracy_m);

  -- Lock the entry, so a retry and the original request cannot both close it.
  select te.* into v_entry
    from public.time_entries te
   where te.id = p_entry_id
     and te.technician_id = auth.uid()
     for update;
  if not found then
    -- Unknown id and someone else's entry look the same.
    raise exception 'no such time entry' using errcode = 'P0002';
  end if;

  if v_entry.check_out_at is not null then
    -- Already closed (a retry, or closed by an admin): return it unchanged.
    return v_entry;
  end if;

  perform set_config('portal.rpc', 'check_out', true);
  update public.time_entries te
     set check_out_at = now(),
         check_out_lat = p_lat,
         check_out_lng = p_lng,
         check_out_accuracy_m = p_accuracy_m
   where te.id = p_entry_id
  returning * into v_entry;
  perform set_config('portal.rpc', '', true);
  return v_entry;
end;
$$;

revoke execute on function public.check_out(uuid, numeric, numeric, numeric) from public, anon;
grant execute on function public.check_out(uuid, numeric, numeric, numeric) to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 3. Visits are cancelled, never deleted
-- -----------------------------------------------------------------------------------------------------
drop policy visits_delete on public.visits;
revoke delete on public.visits from authenticated;

-- Refuses every delete, service_role and the SQL Editor included. A visit leaves the calendar by
-- status = 'cancelled'; time entries linked to it keep their visit_id.
create or replace function private.visit_delete_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'visits are never deleted: set status = ''cancelled''' using errcode = '42501';
end;
$$;

revoke execute on function private.visit_delete_guard() from public, anon, authenticated;

create trigger visits_no_delete before delete on public.visits
  for each row execute function private.visit_delete_guard();
