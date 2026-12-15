-- =====================================================================================================
-- Review round 4 of step 3 (design/PORTAL_PLAN.md): a time entry's visit must belong to the same
-- technician and project as the entry, and a visit with linked time entries keeps its technician and
-- project. To move work elsewhere, the admin cancels the visit and creates a new one.
-- Staging was checked before applying: 0 time entries linked to a visit of another technician or
-- project. The new foreign key validates every existing row anyway, so a mismatch makes this
-- migration fail instead of passing silently.
-- 0001-0003 are already on staging and are not edited.
-- =====================================================================================================

-- The target of the composite key. id alone is already unique; this makes (id, project, technician)
-- referenceable.
alter table public.visits
  add constraint visits_id_member_key unique (id, project_id, technician_id);

-- Replace the single-column link (its "on delete set null" is moot: visits are never deleted, 0003)
-- with a composite one. MATCH SIMPLE: an entry without a visit (visit_id null) is not checked.
alter table public.time_entries drop constraint time_entries_visit_id_fkey;
alter table public.time_entries
  add constraint time_entries_visit_fk foreign key (visit_id, project_id, technician_id)
  references public.visits (id, project_id, technician_id);

drop index public.time_entries_visit_id_idx;
create index time_entries_visit_member_idx on public.time_entries (visit_id, project_id, technician_id);

-- The foreign key already refuses changing technician_id or project_id of a linked visit (the
-- referenced key would change). This trigger says why, before the key check, and points to the fix.
create or replace function private.visit_link_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.project_id is distinct from old.project_id or new.technician_id is distinct from old.technician_id)
     and exists (select 1 from public.time_entries te where te.visit_id = old.id) then
    raise exception 'this visit has time entries: cancel it and create a new visit instead of changing its technician or project'
      using errcode = '23503';
  end if;
  return new;
end;
$$;

revoke execute on function private.visit_link_guard() from public, anon, authenticated;

create trigger visits_link_guard before update of project_id, technician_id on public.visits
  for each row execute function private.visit_link_guard();
