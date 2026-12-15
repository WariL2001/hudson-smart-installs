-- Test helpers for the portal (local test database only; never part of a migration).
-- Runs first (file order) and is not wrapped in a transaction, so the tests schema stays for the
-- other files. Fixtures themselves are created inside each test file's transaction and rolled back.

create extension if not exists pgtap with schema extensions;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated, service_role;

-- Fixed ids, so tests read clearly.
create or replace function tests.id(name text)
returns uuid
language sql
set search_path = ''
immutable
as $$
  select (case name
    when 'admin'    then '00000000-0000-4000-a000-000000000001'
    when 'tech_a'   then '00000000-0000-4000-a000-000000000002'
    when 'tech_b'   then '00000000-0000-4000-a000-000000000003'
    when 'tech_c'   then '00000000-0000-4000-a000-000000000004'
    when 'inactive' then '00000000-0000-4000-a000-000000000005'
    -- sessions: s_<user> fresh; s_tech_a_old created 31 days ago; s_tech_a_idle refreshed 8 days ago
    when 's_admin'       then '00000000-0000-4000-b000-000000000001'
    when 's_tech_a'      then '00000000-0000-4000-b000-000000000002'
    when 's_tech_b'      then '00000000-0000-4000-b000-000000000003'
    when 's_tech_c'      then '00000000-0000-4000-b000-000000000004'
    when 's_inactive'    then '00000000-0000-4000-b000-000000000005'
    when 's_tech_a_old'  then '00000000-0000-4000-b000-000000000006'
    when 's_tech_a_idle' then '00000000-0000-4000-b000-000000000007'
    when 'client_1' then '00000000-0000-4000-c000-000000000001'
    when 'client_2' then '00000000-0000-4000-c000-000000000002'
    when 'project_1' then '00000000-0000-4000-d000-000000000001'
    when 'project_2' then '00000000-0000-4000-d000-000000000002'
    when 'visit_a_p1' then '00000000-0000-4000-e000-000000000001'
    when 'visit_c_p1' then '00000000-0000-4000-e000-000000000002'
    when 'visit_b_p2' then '00000000-0000-4000-e000-000000000003'
    when 'entry_a' then '00000000-0000-4000-f000-000000000001'
    when 'entry_b' then '00000000-0000-4000-f000-000000000002'
    when 'entry_c' then '00000000-0000-4000-f000-000000000003'
    when 'entry_inactive_open' then '00000000-0000-4000-f000-000000000004'
  end)::uuid;
$$;

-- Fixtures (call as postgres, inside the test transaction):
--   project_1 (client_1): tech_a current, tech_c ended, inactive current (open entry)
--   project_2 (client_2): tech_b current
create or replace function tests.seed()
returns void
language plpgsql
set search_path = ''
as $$
declare
  u text;
begin
  foreach u in array array['admin', 'tech_a', 'tech_b', 'tech_c', 'inactive'] loop
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
    values (tests.id(u), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
            u || '@example.test', jsonb_build_object('full_name', initcap(replace(u, '_', ' '))), now(), now());
    insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, aal)
    values (tests.id('s_' || u), tests.id(u), now() - interval '1 day', now() - interval '1 hour',
            (now() - interval '1 hour') at time zone 'UTC', 'aal1');
  end loop;
  insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, aal) values
    (tests.id('s_tech_a_old'),  tests.id('tech_a'), now() - interval '31 days', now() - interval '1 hour',
     (now() - interval '1 hour') at time zone 'UTC', 'aal1'),
    (tests.id('s_tech_a_idle'), tests.id('tech_a'), now() - interval '10 days', now() - interval '8 days',
     (now() - interval '8 days') at time zone 'UTC', 'aal1');

  -- Role and active change only through an admin or the bootstrap flag (as the bootstrap does).
  perform set_config('portal.bootstrap', 'on', true);
  update public.profiles set role = 'admin' where id = tests.id('admin');
  update public.profiles set active = false where id = tests.id('inactive');
  perform set_config('portal.bootstrap', 'off', true);

  insert into public.clients (id, name, phone, email) values
    (tests.id('client_1'), 'Client One', '555-0101', 'one@client.test'),
    (tests.id('client_2'), 'Client Two', '555-0202', 'two@client.test');
  insert into public.client_admin_notes (client_id, notes) values (tests.id('client_1'), 'slow payer');

  insert into public.projects (id, client_id, title, address_line1, city, status, scope) values
    (tests.id('project_1'), tests.id('client_1'), '4 cameras + NVR', '1 Main St', 'Jersey City', 'scheduled', 'rear lot'),
    (tests.id('project_2'), tests.id('client_2'), 'Office Cat6', '2 River Rd', 'Hoboken', 'scheduled', '12 drops');
  insert into public.project_admin_notes (project_id, internal_notes) values (tests.id('project_1'), 'quoted $4,200');
  insert into public.project_services (project_id, service_slug) values
    (tests.id('project_1'), 'security-cameras'), (tests.id('project_1'), 'data-cabling'), (tests.id('project_2'), 'data-cabling');

  insert into public.project_members (project_id, technician_id, ended_at) values
    (tests.id('project_1'), tests.id('tech_a'), null),
    (tests.id('project_1'), tests.id('tech_c'), now() - interval '1 day'),
    (tests.id('project_1'), tests.id('inactive'), null),
    (tests.id('project_2'), tests.id('tech_b'), null);

  insert into public.visits (id, project_id, technician_id, starts_at, ends_at, status) values
    (tests.id('visit_a_p1'), tests.id('project_1'), tests.id('tech_a'), now() + interval '3 days', now() + interval '3 days 2 hours', 'scheduled'),
    (tests.id('visit_c_p1'), tests.id('project_1'), tests.id('tech_c'), now() - interval '5 days', now() - interval '5 days' + interval '2 hours', 'done'),
    (tests.id('visit_b_p2'), tests.id('project_2'), tests.id('tech_b'), now() + interval '2 days', now() + interval '2 days 3 hours', 'scheduled');

  insert into public.project_notes (project_id, author_id, body) values
    (tests.id('project_1'), tests.id('tech_a'), 'A: conduit run done'),
    (tests.id('project_2'), tests.id('tech_b'), 'B: patch panel labelled');

  -- Historical entries (the purge flag skips the correction rule, for fixtures only).
  perform set_config('portal.purge', 'on', true);
  insert into public.time_entries (id, project_id, technician_id, check_in_at, check_out_at, check_in_lat, check_in_lng) values
    (tests.id('entry_a'), tests.id('project_1'), tests.id('tech_a'), now() - interval '2 days 5 hours', now() - interval '2 days 1 hour', 40.7178, -74.0431),
    (tests.id('entry_b'), tests.id('project_2'), tests.id('tech_b'), now() - interval '2 days 6 hours', now() - interval '2 days 3 hours', null, null),
    (tests.id('entry_c'), tests.id('project_1'), tests.id('tech_c'), now() - interval '5 days', now() - interval '5 days' + interval '2 hours', null, null),
    (tests.id('entry_inactive_open'), tests.id('project_1'), tests.id('inactive'), now() - interval '20 hours', null, null, null);
  perform set_config('portal.purge', 'off', true);
end;
$$;

-- Become a signed-in user. aal: 'aal1' or 'aal2'. totp_age: age of the TOTP check in the amr claim
-- (null = no TOTP entry). session: the auth.sessions id carried in the JWT.
-- Become a signed-in user by id. aal: 'aal1' or 'aal2'. totp_age: age of the TOTP check in the amr
-- claim (null = no TOTP entry). session_id: the auth.sessions id carried in the JWT.
create or replace function tests.as_uid(uid uuid, session_id uuid, aal text default 'aal1', totp_age interval default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  amr jsonb := jsonb_build_array(jsonb_build_object('method', 'password', 'timestamp', extract(epoch from now() - interval '1 hour')::bigint));
begin
  if totp_age is not null then
    amr := amr || jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now() - totp_age)::bigint));
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', uid, 'role', 'authenticated', 'aal', aal, 'session_id', session_id, 'amr', amr)::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

-- Same, for the fixture users of tests.seed() by name.
create or replace function tests.as_user(who text, aal text default 'aal1', totp_age interval default null, session text default null)
returns void
language sql
set search_path = ''
as $$ select tests.as_uid(tests.id(who), tests.id(coalesce(session, 's_' || who)), aal, totp_age); $$;

create or replace function tests.as_admin()
returns void
language sql
set search_path = ''
as $$ select tests.as_user('admin', 'aal2', interval '1 hour'); $$;

create or replace function tests.as_anon()
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end;
$$;

-- Row count of a table as the current caller.
create or replace function tests.n(tbl text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  c bigint;
begin
  execute format('select count(*) from public.%I', tbl) into c;
  return c;
end;
$$;

-- Fixtures of 05_concurrency.test.sql. That file must commit its rows (two real sessions), so the
-- cleanup also runs here, first, in case an earlier run stopped half-way.
create or replace function tests.rid(name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select (case name
    when 'admin' then '00000000-0000-4000-a000-0000000000c1'
    when 'tech'  then '00000000-0000-4000-a000-0000000000c2'
    when 's_admin' then '00000000-0000-4000-b000-0000000000c1'
    when 's_tech'  then '00000000-0000-4000-b000-0000000000c2'
    when 'client' then '00000000-0000-4000-c000-0000000000c1'
    when 'p1' then '00000000-0000-4000-d000-0000000000c1'
    when 'p2' then '00000000-0000-4000-d000-0000000000c2'
    when 'p3' then '00000000-0000-4000-d000-0000000000c3'
    when 'p4' then '00000000-0000-4000-d000-0000000000c4'
    when 'p5' then '00000000-0000-4000-d000-0000000000c5'
  end)::uuid;
$$;

create or replace function tests.race_cleanup()
returns void
language plpgsql
set search_path = ''
as $$
declare
  usr uuid[] := array[tests.rid('admin'), tests.rid('tech')];
  proj uuid[] := array[tests.rid('p1'), tests.rid('p2'), tests.rid('p3'), tests.rid('p4'), tests.rid('p5')];
begin
  perform set_config('portal.void_reason', 'test cleanup', true);
  delete from public.time_entries where technician_id = any (usr);
  perform set_config('portal.void_reason', '', true);
  -- Visits are never deleted (0003): only this local test cleanup lifts the guard, in one transaction.
  alter table public.visits disable trigger visits_no_delete;
  delete from public.visits where project_id = any (proj);
  alter table public.visits enable trigger visits_no_delete;
  delete from public.project_members where project_id = any (proj);
  delete from public.projects where id = any (proj);
  delete from public.clients where id = tests.rid('client');
  delete from auth.users where id = any (usr); -- profiles and sessions cascade
  delete from public.audit_log
   where actor_id = any (usr)
      or row_id in (select unnest(usr)::text union all select unnest(proj)::text)
      or (table_name in ('visits', 'time_entries')
          and coalesce(new ->> 'project_id', old ->> 'project_id') in (select unnest(proj)::text));
end;
$$;

select tests.race_cleanup();

grant execute on all functions in schema tests to anon, authenticated, service_role;

select plan(1);
select pass('test helpers installed');
select * from finish();
