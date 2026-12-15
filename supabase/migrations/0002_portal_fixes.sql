-- =====================================================================================================
-- Portal fixes from the step 3 Codex review (design/PORTAL_PLAN.md, "Review round 2").
-- 0001 is already applied to staging, so it is not edited; everything here replaces or adds.
--   1. check_in and scheduled visits serialize on the assignment row, so ending an assignment can
--      never race a check-in or a new visit.
--   2. hours_report sums raw seconds and converts to hours once per row: no per-entry rounding drift.
--   3. (Auth settings live in supabase/config.jsonc.)
--   4. No direct delete on time_entries: admins void an entry with void_time_entry(entry, reason), and
--      the reason is written to audit_log.
-- =====================================================================================================

-- -----------------------------------------------------------------------------------------------------
-- 1. Assignment row locks
-- -----------------------------------------------------------------------------------------------------
-- Ending an assignment is an UPDATE of the project_members row (it takes FOR NO KEY UPDATE on it).
-- check_in locks the same row FOR UPDATE, and a scheduled visit locks it FOR SHARE, before they check
-- ended_at and write. Whichever transaction comes second waits for the first to commit, then sees its
-- result:
--   - assignment ended first: the lock re-reads the row, ended_at is set, the check-in or visit fails;
--   - check-in first: on_assignment_change (a new snapshot per statement) sees the open entry and
--     refuses to end the assignment;
--   - visit first: on_assignment_change's cancel step sees the new visit and cancels it.

create or replace function public.check_in(
  p_project_id uuid,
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
  v_uid uuid := auth.uid();
  v_visit uuid;
  v_entry public.time_entries;
begin
  if not private.is_member(p_project_id) then
    raise exception 'not assigned to this project' using errcode = '42501';
  end if;
  -- Hold the current assignment row until this transaction ends (see above).
  perform 1
    from public.project_members pm
   where pm.project_id = p_project_id
     and pm.technician_id = v_uid
     and pm.ended_at is null
     for update;
  if not found then
    raise exception 'not assigned to this project' using errcode = '42501';
  end if;
  perform private.check_location(p_lat, p_lng, p_accuracy_m);
  if exists (select 1 from public.time_entries te where te.technician_id = v_uid and te.check_out_at is null) then
    raise exception 'already checked in: check out first' using errcode = '23505';
  end if;

  -- Today's visit (America/New_York) on this project, if any: the one starting closest to now.
  select v.id into v_visit
  from public.visits v
  where v.project_id = p_project_id
    and v.technician_id = v_uid
    and v.status = 'scheduled'
    and (v.starts_at at time zone 'America/New_York')::date = (now() at time zone 'America/New_York')::date
  order by abs(extract(epoch from (v.starts_at - now())))
  limit 1;

  perform set_config('portal.rpc', 'check_in', true);
  insert into public.time_entries (project_id, technician_id, visit_id, check_in_at,
                                   check_in_lat, check_in_lng, check_in_accuracy_m)
  values (p_project_id, v_uid, v_visit, now(), p_lat, p_lng, p_accuracy_m)
  returning * into v_entry;
  perform set_config('portal.rpc', '', true);
  return v_entry;
end;
$$;

create or replace function private.check_visit_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'scheduled' then
    -- Hold the current assignment row until this transaction ends (see above).
    perform 1
      from public.project_members pm
     where pm.project_id = new.project_id
       and pm.technician_id = new.technician_id
       and pm.ended_at is null
       for share;
    if not found then
      raise exception 'the technician is not currently assigned to this project' using errcode = '23503';
    end if;
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------------------------------
-- 2. hours_report on raw seconds
-- -----------------------------------------------------------------------------------------------------
-- Every row now carries `seconds` (exact, unrounded). `hours` is seconds / 3600 rounded to 2 decimals
-- once, from that row's own seconds: totals are computed from summed raw seconds, never from rounded
-- entry hours. Clients must not add up the `hours` column themselves. The return type changes, so the
-- function is dropped and created again.
drop function public.hours_report(date, date, uuid, uuid);

create function public.hours_report(
  p_from date,
  p_to date,
  p_technician_id uuid default null,
  p_project_id uuid default null
)
returns table (
  kind text,              -- entry | open | total_technician | total_project | total_week
  technician_id uuid,
  technician_name text,
  project_id uuid,
  project_title text,
  iso_week text,
  entry_id uuid,
  check_in_at timestamptz,
  check_out_at timestamptz,
  seconds numeric,        -- exact elapsed seconds (null for open entries)
  hours numeric           -- round(seconds / 3600, 2), computed once per row
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_admin boolean := private.is_admin();
  v_tech uuid := p_technician_id;
begin
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'give a valid date range' using errcode = '22023';
  end if;
  if not v_admin then
    if not private.is_active() then
      raise exception 'account inactive or session expired' using errcode = '42501';
    end if;
    v_tech := auth.uid();
  end if;

  return query
  with e as (
    select te.id, te.technician_id, pr.full_name, te.project_id, pj.title,
           to_char((te.check_in_at at time zone 'America/New_York')::date, 'IYYY-"W"IW') as wk,
           te.check_in_at, te.check_out_at,
           extract(epoch from (te.check_out_at - te.check_in_at)) as s
    from public.time_entries te
    join public.profiles pr on pr.id = te.technician_id
    join public.projects pj on pj.id = te.project_id
    where (te.check_in_at at time zone 'America/New_York')::date between p_from and p_to
      and (v_tech is null or te.technician_id = v_tech)
      and (p_project_id is null or te.project_id = p_project_id)
  ),
  closed as (select * from e where e.check_out_at is not null),
  rows_ as (
    select 'entry' as k, c.technician_id as t, c.full_name as tn, c.project_id as p, c.title as pt, c.wk as w,
           c.id as eid, c.check_in_at as ci, c.check_out_at as co, c.s as s
      from closed c
    union all
    select 'open', o.technician_id, o.full_name, o.project_id, o.title, o.wk, o.id, o.check_in_at, null::timestamptz, null::numeric
      from e o where o.check_out_at is null
    union all
    select 'total_technician', c.technician_id, min(c.full_name), null::uuid, null::text, null::text, null::uuid, null::timestamptz, null::timestamptz, sum(c.s)
      from closed c group by c.technician_id
    union all
    select 'total_project', null::uuid, null::text, c.project_id, min(c.title), null::text, null::uuid, null::timestamptz, null::timestamptz, sum(c.s)
      from closed c group by c.project_id
    union all
    select 'total_week', null::uuid, null::text, null::uuid, null::text, c.wk, null::uuid, null::timestamptz, null::timestamptz, sum(c.s)
      from closed c group by c.wk
  )
  select r.k, r.t, r.tn, r.p, r.pt, r.w, r.eid, r.ci, r.co, r.s, round(r.s / 3600.0, 2)
    from rows_ r
   order by r.k, r.ci nulls last, r.w nulls last, r.tn nulls last, r.pt nulls last;
end;
$$;

revoke execute on function public.hours_report(date, date, uuid, uuid) from public, anon;
grant execute on function public.hours_report(date, date, uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- 4. Voiding a time entry instead of deleting it directly
-- -----------------------------------------------------------------------------------------------------
drop policy time_entries_delete on public.time_entries;
revoke delete on public.time_entries from authenticated;

-- Any delete, by any role (service_role and the SQL Editor included), needs a reason set by
-- void_time_entry. The audit trigger copies it into audit_log.
create or replace function private.time_entry_delete_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if btrim(coalesce(current_setting('portal.void_reason', true), '')) = '' then
    raise exception 'time entries are voided with void_time_entry(entry_id, reason), not deleted' using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger time_entries_delete_guard before delete on public.time_entries
  for each row execute function private.time_entry_delete_guard();

-- The audit row for a voided entry keeps the old row (without locations) and new = {void_reason}.
create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  loc_cols text[] := array['check_in_lat', 'check_in_lng', 'check_in_accuracy_m',
                           'check_out_lat', 'check_out_lng', 'check_out_accuracy_m'];
  o jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  n jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  loc_changed boolean := false;
  c text;
begin
  if tg_table_name = 'time_entries' then
    foreach c in array loc_cols loop
      if (o -> c) is distinct from (n -> c)
         and not (coalesce(o -> c, 'null'::jsonb) = 'null'::jsonb and coalesce(n -> c, 'null'::jsonb) = 'null'::jsonb) then
        loc_changed := true;
      end if;
    end loop;
    o := o - loc_cols;
    n := n - loc_cols;
    if loc_changed then
      n := coalesce(n, '{}'::jsonb) || jsonb_build_object('location_changed', true);
    end if;
    if tg_op = 'DELETE' then
      n := coalesce(n, '{}'::jsonb) || jsonb_build_object('void_reason', current_setting('portal.void_reason', true));
    end if;
  end if;
  insert into public.audit_log (actor_id, table_name, row_id, action, old, new)
  values (auth.uid(), tg_table_name, coalesce(o ->> 'id', n ->> 'id'), lower(tg_op), o, n);
  return null;
end;
$$;

revoke execute on function private.time_entry_delete_guard(), private.audit_row() from public, anon, authenticated;

-- Admin only (fresh aal2). Removes the entry from hours; audit_log keeps the old row, the admin as
-- actor and the reason.
create or replace function public.void_time_entry(p_entry_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'a reason is required to void a time entry' using errcode = '23514';
  end if;
  perform set_config('portal.void_reason', btrim(p_reason), true);
  delete from public.time_entries where id = p_entry_id;
  if not found then
    perform set_config('portal.void_reason', '', true);
    raise exception 'no such time entry' using errcode = 'P0002';
  end if;
  perform set_config('portal.void_reason', '', true);
end;
$$;

revoke execute on function public.void_time_entry(uuid, text) from public, anon;
grant execute on function public.void_time_entry(uuid, text) to authenticated;
