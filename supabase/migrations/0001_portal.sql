-- =====================================================================================================
-- Staff portal, phase 1 (design/PORTAL_PLAN.md sections 1 and 2).
--
-- Every table is in public (reachable through the Data API) with RLS on and nothing granted to anon.
-- Helper functions live in the private schema, which the Data API does not expose.
-- Admin-only data lives in its own tables, never as columns next to data technicians can read: both
-- roles are the same Postgres role (authenticated), and RLS works on whole rows.
-- =====================================================================================================

create extension if not exists pg_cron with schema pg_catalog;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'technician');
create type public.project_status as enum ('lead', 'scheduled', 'in_progress', 'on_hold', 'completed', 'cancelled');
create type public.visit_status as enum ('scheduled', 'done', 'cancelled');

-- -----------------------------------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text,
  role public.app_role not null default 'technician',
  active boolean not null default true,
  calendar_color text check (calendar_color is null or calendar_color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  phone text,
  email text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.client_admin_notes (
  client_id uuid primary key references public.clients (id) on delete cascade,
  notes text,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

create table public.services (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  label text not null,
  active boolean not null default true,
  sort int not null default 0
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  title text not null check (btrim(title) <> ''),
  address_line1 text not null,
  address_line2 text,
  city text,
  state text not null default 'NJ',
  zip text,
  status public.project_status not null default 'lead',
  scope text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_client_id_idx on public.projects (client_id);

create table public.project_admin_notes (
  project_id uuid primary key references public.projects (id) on delete cascade,
  internal_notes text,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

create table public.project_services (
  project_id uuid not null references public.projects (id) on delete cascade,
  service_slug text not null references public.services (slug),
  primary key (project_id, service_slug)
);
create index project_services_service_slug_idx on public.project_services (service_slug);

-- The assignment. Rows are never deleted (history keeps its foreign keys); ended_at null = current.
create table public.project_members (
  project_id uuid not null references public.projects (id) on delete restrict,
  technician_id uuid not null references public.profiles (id),
  assigned_at timestamptz not null default now(),
  assigned_by uuid references public.profiles (id),
  ended_at timestamptz,
  ended_by uuid references public.profiles (id),
  primary key (project_id, technician_id)
);
create index project_members_technician_id_idx on public.project_members (technician_id) where ended_at is null;

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  technician_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.visit_status not null default 'scheduled',
  notes text,
  created_by uuid references public.profiles (id),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint visits_time_order check (ends_at > starts_at),
  -- A visit can only go to an assigned technician.
  constraint visits_member_fk foreign key (project_id, technician_id)
    references public.project_members (project_id, technician_id)
);
create index visits_technician_starts_idx on public.visits (technician_id, starts_at);

-- Field log. Append-only for technicians.
create table public.project_notes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid not null references public.profiles (id),
  body text not null check (btrim(body) <> ''),
  created_at timestamptz not null default now()
);
create index project_notes_project_id_idx on public.project_notes (project_id, created_at);
create index project_notes_author_id_idx on public.project_notes (author_id);

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  technician_id uuid not null,
  visit_id uuid references public.visits (id) on delete set null,
  check_in_at timestamptz not null,
  check_out_at timestamptz,
  check_in_lat numeric(9, 6) check (check_in_lat between -90 and 90),
  check_in_lng numeric(9, 6) check (check_in_lng between -180 and 180),
  check_in_accuracy_m numeric(8, 1) check (check_in_accuracy_m >= 0),
  check_out_lat numeric(9, 6) check (check_out_lat between -90 and 90),
  check_out_lng numeric(9, 6) check (check_out_lng between -180 and 180),
  check_out_accuracy_m numeric(8, 1) check (check_out_accuracy_m >= 0),
  edited_by uuid references public.profiles (id),
  edited_at timestamptz,
  edit_reason text,
  created_at timestamptz not null default now(),
  constraint time_entries_time_order check (check_out_at is null or check_out_at > check_in_at),
  constraint time_entries_member_fk foreign key (project_id, technician_id)
    references public.project_members (project_id, technician_id)
);
-- One open entry per technician.
create unique index time_entries_one_open_per_technician on public.time_entries (technician_id) where check_out_at is null;
create index time_entries_technician_check_in_idx on public.time_entries (technician_id, check_in_at);
create index time_entries_visit_id_idx on public.time_entries (visit_id);
create index time_entries_edited_by_idx on public.time_entries (edited_by);

-- Insert-only, written by triggers. Never holds a location (see private.audit_row).
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  table_name text not null,
  row_id text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  old jsonb,
  new jsonb,
  at timestamptz not null default now()
);
create index audit_log_table_row_idx on public.audit_log (table_name, row_id);
create index audit_log_at_idx on public.audit_log (at);

-- Foreign-key indexes for the remaining *_by columns (Performance Advisor: unindexed foreign keys).
create index clients_created_by_idx on public.clients (created_by);
create index client_admin_notes_updated_by_idx on public.client_admin_notes (updated_by);
create index projects_created_by_idx on public.projects (created_by);
create index project_admin_notes_updated_by_idx on public.project_admin_notes (updated_by);
create index project_members_assigned_by_idx on public.project_members (assigned_by);
create index project_members_ended_by_idx on public.project_members (ended_by);
create index visits_created_by_idx on public.visits (created_by);
create index visits_updated_by_idx on public.visits (updated_by);
create index visits_member_idx on public.visits (project_id, technician_id);
create index time_entries_member_idx on public.time_entries (project_id, technician_id);

-- -----------------------------------------------------------------------------------------------------
-- Helper functions (private, security definer, stable, empty search_path)
-- -----------------------------------------------------------------------------------------------------

-- The JWT's session still exists, was created less than 30 days ago and was last refreshed less than
-- 7 days ago. The Free plan has no session time-box or inactivity timeout, so they are enforced here.
-- auth.sessions (checked in the local stack, Auth schema of 2026-12): id, user_id, created_at,
-- updated_at, refreshed_at (timestamp without time zone, UTC), not_after (timestamptz), aal, ...
create or replace function private.session_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.sessions s
    where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and s.user_id = auth.uid()
      and s.created_at > now() - interval '30 days'
      and coalesce(s.refreshed_at at time zone 'UTC', s.updated_at, s.created_at) > now() - interval '7 days'
      and (s.not_after is null or s.not_after > now())
  );
$$;

create or replace function private.is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.session_ok()
     and exists (select 1 from public.profiles p where p.id = auth.uid() and p.active);
$$;

-- Admin = active, role admin, aal2, and a TOTP check less than 12 hours old (the step-up).
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active()
     and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (
       select 1
       from jsonb_array_elements(
              case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end
            ) as m(entry)
       where m.entry ->> 'method' = 'totp'
         and (m.entry ->> 'timestamp') ~ '^[0-9]+$'
         and to_timestamp((m.entry ->> 'timestamp')::bigint) > now() - interval '12 hours'
     );
$$;

-- Current (not ended) assignment of the caller on that project.
create or replace function private.is_member(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active()
     and exists (
       select 1 from public.project_members pm
       where pm.project_id = p_project_id
         and pm.technician_id = auth.uid()
         and pm.ended_at is null
     );
$$;

revoke execute on function private.session_ok(), private.is_active(), private.is_admin(), private.is_member(uuid)
  from public, anon;
grant execute on function private.session_ok(), private.is_active(), private.is_admin(), private.is_member(uuid)
  to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles for each row execute function private.set_updated_at();
create trigger clients_updated_at before update on public.clients for each row execute function private.set_updated_at();
create trigger client_admin_notes_updated_at before update on public.client_admin_notes for each row execute function private.set_updated_at();
create trigger projects_updated_at before update on public.projects for each row execute function private.set_updated_at();
create trigger project_admin_notes_updated_at before update on public.project_admin_notes for each row execute function private.set_updated_at();
create trigger visits_updated_at before update on public.visits for each row execute function private.set_updated_at();

-- A new auth user (always an invitation: sign-ups are off) gets a technician profile.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- profiles.email is a read-only copy of auth.users.email.
create or replace function private.sync_user_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('portal.email_sync', 'on', true);
  update public.profiles set email = new.email where id = new.id;
  perform set_config('portal.email_sync', 'off', true);
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.sync_user_email();

-- Only an admin (or the bootstrap function) changes role and active; email follows auth.users only.
create or replace function private.protect_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
    raise exception 'profiles.id and created_at cannot change' using errcode = '42501';
  end if;
  if new.email is distinct from old.email
     and coalesce(current_setting('portal.email_sync', true), '') <> 'on' then
    raise exception 'profiles.email is copied from auth.users and cannot be edited' using errcode = '42501';
  end if;
  if (new.role is distinct from old.role or new.active is distinct from old.active)
     and not private.is_admin()
     and coalesce(current_setting('portal.bootstrap', true), '') <> 'on' then
    raise exception 'only an admin can change role or active' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_protect before update on public.profiles for each row execute function private.protect_profile();

-- Ending an assignment: refused while the technician has an open entry on that project; cancels that
-- technician's future scheduled visits on it. Past visits and time entries stay.
create or replace function private.on_assignment_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_id is distinct from old.project_id or new.technician_id is distinct from old.technician_id then
    raise exception 'an assignment cannot be moved; end it and create another' using errcode = '42501';
  end if;
  if old.ended_at is null and new.ended_at is not null then
    if exists (
      select 1 from public.time_entries te
      where te.project_id = new.project_id and te.technician_id = new.technician_id and te.check_out_at is null
    ) then
      raise exception 'close the technician''s open time entry on this project first' using errcode = 'P0001';
    end if;
    update public.visits v
       set status = 'cancelled', updated_by = auth.uid()
     where v.project_id = new.project_id
       and v.technician_id = new.technician_id
       and v.status = 'scheduled'
       and v.starts_at > now();
    new.ended_by := coalesce(new.ended_by, auth.uid());
  elsif old.ended_at is not null and new.ended_at is null then
    -- Reassigning.
    new.assigned_at := now();
    new.assigned_by := coalesce(auth.uid(), new.assigned_by);
    new.ended_by := null;
  end if;
  return new;
end;
$$;

create trigger project_members_on_change before update on public.project_members for each row execute function private.on_assignment_change();

-- A scheduled visit needs a current assignment (the composite FK only proves the row exists).
create or replace function private.check_visit_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'scheduled' and not exists (
    select 1 from public.project_members pm
    where pm.project_id = new.project_id and pm.technician_id = new.technician_id and pm.ended_at is null
  ) then
    raise exception 'the technician is not currently assigned to this project' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger visits_check_member before insert or update on public.visits for each row execute function private.check_visit_member();

-- Time entries: check_in/check_out (flag portal.rpc) and the location purge (flag portal.purge) are the
-- only writers that need no reason. Any other insert or update is an admin correction: edit_reason is
-- required, and edited_by/edited_at are set here.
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

create trigger time_entries_guard before insert or update on public.time_entries for each row execute function private.time_entry_guard();

-- Audit trail. Location columns never enter audit_log: they are removed from old and new, and only
-- location_changed: true is recorded.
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
  end if;
  insert into public.audit_log (actor_id, table_name, row_id, action, old, new)
  values (auth.uid(), tg_table_name, coalesce(n ->> 'id', o ->> 'id'), lower(tg_op), o, n);
  return null;
end;
$$;

create trigger profiles_audit after insert or update or delete on public.profiles for each row execute function private.audit_row();
create trigger projects_audit after insert or update or delete on public.projects for each row execute function private.audit_row();
create trigger visits_audit after insert or update or delete on public.visits for each row execute function private.audit_row();
create trigger time_entries_audit after insert or update or delete on public.time_entries for each row execute function private.audit_row();

-- Trigger functions are never called directly.
revoke execute on function private.set_updated_at(), private.handle_new_user(), private.sync_user_email(),
  private.protect_profile(), private.on_assignment_change(), private.check_visit_member(),
  private.time_entry_guard(), private.audit_row()
  from public, anon, authenticated;

-- -----------------------------------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.client_admin_notes enable row level security;
alter table public.services enable row level security;
alter table public.projects enable row level security;
alter table public.project_admin_notes enable row level security;
alter table public.project_services enable row level security;
alter table public.project_members enable row level security;
alter table public.visits enable row level security;
alter table public.project_notes enable row level security;
alter table public.time_entries enable row level security;
alter table public.audit_log enable row level security;

-- Nothing for anon. authenticated gets table privileges; RLS decides the rows.
revoke all on public.profiles, public.clients, public.client_admin_notes, public.services, public.projects,
  public.project_admin_notes, public.project_services, public.project_members, public.visits,
  public.project_notes, public.time_entries, public.audit_log
  from anon, authenticated;
grant select, insert, update, delete on public.profiles, public.clients, public.client_admin_notes,
  public.services, public.projects, public.project_admin_notes, public.project_services, public.visits,
  public.project_notes, public.time_entries
  to authenticated;
grant select, insert, update on public.project_members to authenticated; -- never deleted
grant select on public.audit_log to authenticated;                        -- written by triggers only

-- One policy per table and action (no overlapping permissive policies): admin rights and technician
-- rights are joined with "or" inside the same policy. Admin writes use a policy per command.

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using ((select private.is_admin()) or (id = (select auth.uid()) and (select private.is_active())));
create policy profiles_insert on public.profiles for insert to authenticated
  with check ((select private.is_admin()));
create policy profiles_update on public.profiles for update to authenticated
  using ((select private.is_admin()) or (id = (select auth.uid()) and (select private.is_active())))
  with check ((select private.is_admin()) or (id = (select auth.uid()) and (select private.is_active())));
create policy profiles_delete on public.profiles for delete to authenticated
  using ((select private.is_admin()));

-- clients: technicians see the contact row of clients on their current assignments only.
create policy clients_select on public.clients for select to authenticated
  using ((select private.is_admin())
         or exists (select 1 from public.projects p where p.client_id = clients.id and private.is_member(p.id)));
create policy clients_insert on public.clients for insert to authenticated
  with check ((select private.is_admin()));
create policy clients_update on public.clients for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy clients_delete on public.clients for delete to authenticated
  using ((select private.is_admin()));

-- client_admin_notes, project_admin_notes, audit_log: admins only.
create policy client_admin_notes_admin on public.client_admin_notes for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy project_admin_notes_admin on public.project_admin_notes for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy audit_log_select on public.audit_log for select to authenticated
  using ((select private.is_admin()));

-- services: every active staff member reads them (is_admin implies is_active); admins edit.
create policy services_select on public.services for select to authenticated
  using ((select private.is_active()));
create policy services_insert on public.services for insert to authenticated
  with check ((select private.is_admin()));
create policy services_update on public.services for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy services_delete on public.services for delete to authenticated
  using ((select private.is_admin()));

-- projects: technicians read their current projects; status changes go through set_project_status.
create policy projects_select on public.projects for select to authenticated
  using ((select private.is_admin()) or private.is_member(id));
create policy projects_insert on public.projects for insert to authenticated
  with check ((select private.is_admin()));
create policy projects_update on public.projects for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy projects_delete on public.projects for delete to authenticated
  using ((select private.is_admin()));

create policy project_services_select on public.project_services for select to authenticated
  using ((select private.is_admin()) or private.is_member(project_id));
create policy project_services_insert on public.project_services for insert to authenticated
  with check ((select private.is_admin()));
create policy project_services_update on public.project_services for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy project_services_delete on public.project_services for delete to authenticated
  using ((select private.is_admin()));

-- project_members: no delete policy for anyone (assignments end, they are never deleted).
create policy project_members_select on public.project_members for select to authenticated
  using ((select private.is_admin()) or (technician_id = (select auth.uid()) and (select private.is_active())));
create policy project_members_insert on public.project_members for insert to authenticated
  with check ((select private.is_admin()));
create policy project_members_update on public.project_members for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- visits: only admins schedule and reschedule (owner decision).
create policy visits_select on public.visits for select to authenticated
  using ((select private.is_admin()) or (technician_id = (select auth.uid()) and private.is_member(project_id)));
create policy visits_insert on public.visits for insert to authenticated
  with check ((select private.is_admin()));
create policy visits_update on public.visits for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy visits_delete on public.visits for delete to authenticated
  using ((select private.is_admin()));

-- project_notes: append-only for technicians.
create policy project_notes_select on public.project_notes for select to authenticated
  using ((select private.is_admin()) or private.is_member(project_id));
create policy project_notes_insert on public.project_notes for insert to authenticated
  with check ((select private.is_admin())
              or (private.is_member(project_id) and author_id = (select auth.uid())));
create policy project_notes_update on public.project_notes for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy project_notes_delete on public.project_notes for delete to authenticated
  using ((select private.is_admin()));

-- time_entries: technicians read their own; they write only through check_in / check_out.
create policy time_entries_select on public.time_entries for select to authenticated
  using ((select private.is_admin()) or (technician_id = (select auth.uid()) and (select private.is_active())));
create policy time_entries_insert on public.time_entries for insert to authenticated
  with check ((select private.is_admin()));
create policy time_entries_update on public.time_entries for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy time_entries_delete on public.time_entries for delete to authenticated
  using ((select private.is_admin()));

-- -----------------------------------------------------------------------------------------------------
-- RPCs for the portal (security definer, authenticated only)
-- -----------------------------------------------------------------------------------------------------
create or replace function private.check_location(p_lat numeric, p_lng numeric, p_accuracy_m numeric)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if (p_lat is null) <> (p_lng is null) then
    raise exception 'latitude and longitude come together' using errcode = '22023';
  end if;
  if p_lat is null and p_accuracy_m is not null then
    raise exception 'accuracy without a location' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function private.check_location(numeric, numeric, numeric) from public, anon, authenticated;

-- Check in now (server time) on a project the caller is currently assigned to.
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

-- Close the caller's open entry now. Requires an active account and a valid session: a deactivated
-- technician cannot change their hours; an admin closes the entry with a reason.
create or replace function public.check_out(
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

  perform set_config('portal.rpc', 'check_out', true);
  update public.time_entries te
     set check_out_at = now(),
         check_out_lat = p_lat,
         check_out_lng = p_lng,
         check_out_accuracy_m = p_accuracy_m
   where te.technician_id = auth.uid()
     and te.check_out_at is null
  returning * into v_entry;
  perform set_config('portal.rpc', '', true);

  if v_entry.id is null then
    raise exception 'not checked in' using errcode = 'P0002';
  end if;
  return v_entry;
end;
$$;

-- Technicians may set only in_progress or completed (owner decision); nothing else changes.
create or replace function public.set_project_status(p_project_id uuid, p_status public.project_status)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_member(p_project_id) then
    raise exception 'not assigned to this project' using errcode = '42501';
  end if;
  if p_status not in ('in_progress', 'completed') then
    raise exception 'technicians can only set in_progress or completed' using errcode = '42501';
  end if;
  update public.projects set status = p_status where id = p_project_id;
end;
$$;

-- Colleagues on a project: name and color only (no phone or email).
create or replace function public.project_team(p_project_id uuid)
returns table (id uuid, full_name text, calendar_color text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not (private.is_member(p_project_id) or private.is_admin()) then
    raise exception 'not assigned to this project' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, p.calendar_color
    from public.project_members pm
    join public.profiles p on p.id = pm.technician_id
    where pm.project_id = p_project_id and pm.ended_at is null and p.active
    order by p.full_name;
end;
$$;

-- Hours. Admin: any technician. Anyone else: forced to their own entries, project title only, so a
-- technician keeps their hours after an assignment ends without regaining the project.
-- Days and ISO weeks are in America/New_York; an entry counts on its check-in day. Open entries are
-- listed apart (kind = 'open') and never summed. Phase 1: raw check-in to check-out, no breaks.
create or replace function public.hours_report(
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
  hours numeric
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
           round(extract(epoch from (te.check_out_at - te.check_in_at)) / 3600.0, 2) as h
    from public.time_entries te
    join public.profiles pr on pr.id = te.technician_id
    join public.projects pj on pj.id = te.project_id
    where (te.check_in_at at time zone 'America/New_York')::date between p_from and p_to
      and (v_tech is null or te.technician_id = v_tech)
      and (p_project_id is null or te.project_id = p_project_id)
  ),
  closed as (select * from e where e.check_out_at is not null)
  select 'entry', c.technician_id, c.full_name, c.project_id, c.title, c.wk, c.id, c.check_in_at, c.check_out_at, c.h
    from closed c
  union all
  select 'open', o.technician_id, o.full_name, o.project_id, o.title, o.wk, o.id, o.check_in_at, null::timestamptz, null::numeric
    from e o where o.check_out_at is null
  union all
  select 'total_technician', c.technician_id, min(c.full_name), null::uuid, null::text, null::text, null::uuid, null::timestamptz, null::timestamptz, sum(c.h)
    from closed c group by c.technician_id
  union all
  select 'total_project', null::uuid, null::text, c.project_id, min(c.title), null::text, null::uuid, null::timestamptz, null::timestamptz, sum(c.h)
    from closed c group by c.project_id
  union all
  select 'total_week', null::uuid, null::text, null::uuid, null::text, c.wk, null::uuid, null::timestamptz, null::timestamptz, sum(c.h)
    from closed c group by c.wk
  order by 1, 9 nulls last, 6;
end;
$$;

revoke execute on function public.check_in(uuid, numeric, numeric, numeric), public.check_out(numeric, numeric, numeric),
  public.set_project_status(uuid, public.project_status), public.project_team(uuid),
  public.hours_report(date, date, uuid, uuid)
  from public, anon;
grant execute on function public.check_in(uuid, numeric, numeric, numeric), public.check_out(numeric, numeric, numeric),
  public.set_project_status(uuid, public.project_status), public.project_team(uuid),
  public.hours_report(date, date, uuid, uuid)
  to authenticated;

-- -----------------------------------------------------------------------------------------------------
-- First admin. Run once in the dashboard SQL Editor (as postgres): select private.bootstrap_admin('you@...');
-- Fails once an active admin exists. No client role can execute it.
-- -----------------------------------------------------------------------------------------------------
create or replace function private.bootstrap_admin(p_email text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if exists (select 1 from public.profiles where role = 'admin' and active) then
    raise exception 'an active admin already exists' using errcode = '42501';
  end if;
  select id into v_id from public.profiles where lower(email) = lower(btrim(p_email));
  if v_id is null then
    raise exception 'no profile with that email: invite the user first' using errcode = 'P0002';
  end if;
  perform set_config('portal.bootstrap', 'on', true);
  update public.profiles set role = 'admin', active = true where id = v_id; -- audited by profiles_audit
  perform set_config('portal.bootstrap', 'off', true);
  return v_id;
end;
$$;
revoke execute on function private.bootstrap_admin(text) from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------------------------------
-- Location retention: 90 days (owner decision). Nightly at 07:15 UTC (about 2-3 a.m. in New Jersey).
-- Times stay; only the six location columns are cleared. The audit trigger records no coordinates.
-- -----------------------------------------------------------------------------------------------------
create or replace function private.purge_old_locations()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  perform set_config('portal.purge', 'on', true);
  update public.time_entries
     set check_in_lat = null, check_in_lng = null, check_in_accuracy_m = null,
         check_out_lat = null, check_out_lng = null, check_out_accuracy_m = null
   where check_in_at < now() - interval '90 days'
     and (check_in_lat is not null or check_in_lng is not null or check_in_accuracy_m is not null
          or check_out_lat is not null or check_out_lng is not null or check_out_accuracy_m is not null);
  get diagnostics n = row_count;
  perform set_config('portal.purge', 'off', true);
  return n;
end;
$$;
revoke execute on function private.purge_old_locations() from public, anon, authenticated, service_role;

select cron.schedule('portal-purge-old-locations', '15 7 * * *', 'select private.purge_old_locations()');

-- -----------------------------------------------------------------------------------------------------
-- Seed: the site's service categories (app/(site)/services/page.tsx).
-- -----------------------------------------------------------------------------------------------------
insert into public.services (slug, label, sort) values
  ('security-cameras', 'Security cameras', 10),
  ('data-cabling', 'Data cabling and network wiring', 20),
  ('smart-home', 'Smart home devices', 30),
  ('access-control', 'Access control', 40),
  ('tv-mounting', 'TV mounting and cable management', 50),
  ('low-voltage', 'Low-voltage electrical work', 60)
on conflict (slug) do nothing;
