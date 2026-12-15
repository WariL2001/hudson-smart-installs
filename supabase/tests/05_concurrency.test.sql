-- Two-session races between ending an assignment and check-in / visit scheduling (0002_portal_fixes.sql).
-- Each race opens two real sessions with dblink, so the fixtures must be committed: this file runs
-- in autocommit and removes its own rows at the start and the end. Its ids do not overlap
-- tests.seed().
--
-- Without the row locks of 0002 each race below commits both sides: an open entry or a scheduled
-- visit on an ended assignment, and the "waits" checks fail because nothing blocks.

create extension if not exists dblink with schema extensions;

-- tests.rid() and tests.race_cleanup() live in 00_helpers.test.sql, which also runs the cleanup first,
-- so rows left by an interrupted run never reach the other test files.

-- Result of an async dblink query: 'ok:<value>' or 'error:<message>'. Drains the connection.
create or replace function tests.race_result(conn text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v text;
  msg text;
begin
  select string_agg(t.x, ',') into v from extensions.dblink_get_result(conn, false) as t(x text);
  msg := extensions.dblink_error_message(conn);
  perform 1 from extensions.dblink_get_result(conn, false) as t(x text);
  return case when msg is null or msg in ('', 'OK') then 'ok:' || coalesce(v, '') else 'error:' || msg end;
end;
$$;

-- One session, signed in: begin a transaction and set the JWT claims.
create or replace function tests.race_begin(conn text, who text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform extensions.dblink_exec(conn, 'begin');
  if who = 'admin' then
    perform 1 from extensions.dblink(conn, format('select tests.as_uid(%L, %L, %L, %L)::text', tests.rid('admin'), tests.rid('s_admin'), 'aal2', '1 hour')) as t(x text);
  else
    perform 1 from extensions.dblink(conn, format('select tests.as_uid(%L, %L)::text', tests.rid('tech'), tests.rid('s_tech'))) as t(x text);
  end if;
end;
$$;

select tests.race_cleanup();

-- Committed fixtures: an admin, a technician assigned to p1..p4.
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  (tests.rid('admin'), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'race.admin@example.test', '{"full_name":"Race Admin"}', now(), now()),
  (tests.rid('tech'),  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'race.tech@example.test',  '{"full_name":"Race Tech"}',  now(), now());
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, aal) values
  (tests.rid('s_admin'), tests.rid('admin'), now() - interval '1 day', now(), now() at time zone 'UTC', 'aal2'),
  (tests.rid('s_tech'),  tests.rid('tech'),  now() - interval '1 day', now(), now() at time zone 'UTC', 'aal1');
do $$
begin
  perform set_config('portal.bootstrap', 'on', true);
  update public.profiles set role = 'admin' where id = tests.rid('admin');
end;
$$;
insert into public.clients (id, name) values (tests.rid('client'), 'Race Client');
insert into public.projects (id, client_id, title, address_line1)
select tests.rid(p), tests.rid('client'), 'Race ' || p, '1 Test St' from unnest(array['p1', 'p2', 'p3', 'p4', 'p5']) as p;
insert into public.project_members (project_id, technician_id)
select tests.rid(p), tests.rid('tech') from unnest(array['p1', 'p2', 'p3', 'p4', 'p5']) as p;
-- A closed entry on p5 for race 5 (fixture: the purge flag skips the correction rule).
do $$
begin
  perform set_config('portal.purge', 'on', true);
  insert into public.time_entries (project_id, technician_id, check_in_at, check_out_at)
  values (tests.rid('p5'), tests.rid('tech'), now() - interval '1 day 3 hours', now() - interval '1 day');
end;
$$;

select no_plan();

-- dblink needs a password-authenticated connection; the local stack trusts 127.0.0.1, so connect to the
-- server's own network address (scram-sha-256). Local test stack only: postgres / postgres.
select extensions.dblink_connect(c, format('host=%s port=5432 dbname=postgres user=postgres password=postgres', host(inet_server_addr())))
  from unnest(array['race_a', 'race_b']) as c;

-- =====================================================================================================
-- Race 1: the admin ends the assignment first; the check-in arrives before that commits.
-- =====================================================================================================
select tests.race_begin('race_a', 'admin');
select extensions.dblink_exec('race_a', format(
  'update public.project_members set ended_at = now() where project_id = %L and technician_id = %L', tests.rid('p1'), tests.rid('tech')));
select tests.race_begin('race_b', 'tech');
select extensions.dblink_send_query('race_b', format('select (public.check_in(%L)).id::text', tests.rid('p1')));
select pg_sleep(0.5);
select is(extensions.dblink_is_busy('race_b'), 1, 'race 1: check_in waits on the assignment row while it is being ended');
select extensions.dblink_exec('race_a', 'commit');
select matches(tests.race_result('race_b'), '^error:.*not assigned to this project', 'race 1: check_in then fails: not assigned');
select extensions.dblink_exec('race_b', 'commit'); -- commit, not rollback: whatever succeeded must hold up
select is((select count(*) from public.time_entries where project_id = tests.rid('p1')), 0::bigint, 'race 1: no time entry on the ended assignment');
select isnt((select ended_at from public.project_members where project_id = tests.rid('p1')), null, 'race 1: the assignment is ended');

-- =====================================================================================================
-- Race 2: the technician checks in first; the admin tries to end the assignment before that commits.
-- =====================================================================================================
select tests.race_begin('race_b', 'tech');
select x is not null as checked_in from extensions.dblink('race_b', format('select (public.check_in(%L)).id::text', tests.rid('p2'))) as t(x text);
select tests.race_begin('race_a', 'admin');
select extensions.dblink_send_query('race_a', format(
  'update public.project_members set ended_at = now() where project_id = %L and technician_id = %L returning project_id::text',
  tests.rid('p2'), tests.rid('tech')));
select pg_sleep(0.5);
select is(extensions.dblink_is_busy('race_a'), 1, 'race 2: ending the assignment waits for the check-in');
select extensions.dblink_exec('race_b', 'commit');
select matches(tests.race_result('race_a'), '^error:.*close the technician''s open time entry', 'race 2: ending then fails: open entry');
select extensions.dblink_exec('race_a', 'commit');
select is((select ended_at from public.project_members where project_id = tests.rid('p2')), null, 'race 2: the assignment is still current');
select is((select count(*) from public.time_entries where project_id = tests.rid('p2') and check_out_at is null), 1::bigint, 'race 2: the open entry is on a current assignment');
select is(
  (select count(*) from public.time_entries te join public.project_members pm using (project_id, technician_id)
    where te.technician_id = tests.rid('tech') and te.check_out_at is null and pm.ended_at is not null),
  0::bigint, 'after races 1-2: no open entry on an ended assignment');

-- =====================================================================================================
-- Race 3: the admin ends the assignment first; another admin session schedules a visit meanwhile.
-- =====================================================================================================
select tests.race_begin('race_a', 'admin');
select extensions.dblink_exec('race_a', format(
  'update public.project_members set ended_at = now() where project_id = %L and technician_id = %L', tests.rid('p3'), tests.rid('tech')));
select tests.race_begin('race_b', 'admin');
select extensions.dblink_send_query('race_b', format(
  'insert into public.visits (project_id, technician_id, starts_at, ends_at) values (%L, %L, now() + interval ''1 day'', now() + interval ''1 day 2 hours'') returning id::text',
  tests.rid('p3'), tests.rid('tech')));
select pg_sleep(0.5);
select is(extensions.dblink_is_busy('race_b'), 1, 'race 3: scheduling waits on the assignment row while it is being ended');
select extensions.dblink_exec('race_a', 'commit');
select matches(tests.race_result('race_b'), '^error:.*not currently assigned', 'race 3: the visit is then refused');
select extensions.dblink_exec('race_b', 'commit');
select is((select count(*) from public.visits where project_id = tests.rid('p3')), 0::bigint, 'race 3: no visit on the ended assignment');

-- =====================================================================================================
-- Race 4: a visit is scheduled first; the assignment is ended before that commits.
-- =====================================================================================================
select tests.race_begin('race_b', 'admin');
select extensions.dblink_exec('race_b', format(
  'insert into public.visits (project_id, technician_id, starts_at, ends_at) values (%L, %L, now() + interval ''1 day'', now() + interval ''1 day 2 hours'')',
  tests.rid('p4'), tests.rid('tech')));
select tests.race_begin('race_a', 'admin');
select extensions.dblink_send_query('race_a', format(
  'update public.project_members set ended_at = now() where project_id = %L and technician_id = %L returning project_id::text',
  tests.rid('p4'), tests.rid('tech')));
select pg_sleep(0.5);
select is(extensions.dblink_is_busy('race_a'), 1, 'race 4: ending the assignment waits for the new visit');
select extensions.dblink_exec('race_b', 'commit');
select is(tests.race_result('race_a'), 'ok:' || tests.rid('p4')::text, 'race 4: ending then succeeds');
select extensions.dblink_exec('race_a', 'commit');
select results_eq(
  $$ select status::text from public.visits where project_id = tests.rid('p4') $$,
  $$ values ('cancelled') $$, 'race 4: the new visit was cancelled with the assignment');
select is(
  (select count(*) from public.visits v join public.project_members pm using (project_id, technician_id)
    where v.technician_id = tests.rid('tech') and v.status = 'scheduled' and pm.ended_at is not null),
  0::bigint, 'after races 3-4: no scheduled visit on an ended assignment');

-- =====================================================================================================
-- Race 5: the admin ends the assignment; a second admin session tries corrections meanwhile.
-- Admin corrections can only leave entries closed (0003), so no order can produce an open entry.
-- =====================================================================================================
select tests.race_begin('race_a', 'admin');
select extensions.dblink_exec('race_a', format(
  'update public.project_members set ended_at = now() where project_id = %L and technician_id = %L', tests.rid('p5'), tests.rid('tech')));
select tests.race_begin('race_b', 'admin');
select extensions.dblink_send_query('race_b', format(
  'update public.time_entries set check_out_at = null, edit_reason = %L where project_id = %L returning id::text', 'reopen', tests.rid('p5')));
select matches(tests.race_result('race_b'), '^error:.*must leave the time entry closed', 'race 5: reopening during the termination is refused');
select extensions.dblink_exec('race_b', 'rollback');
select tests.race_begin('race_b', 'admin');
select extensions.dblink_send_query('race_b', format(
  'insert into public.time_entries (project_id, technician_id, check_in_at, edit_reason) values (%L, %L, now() - interval ''1 hour'', %L) returning id::text',
  tests.rid('p5'), tests.rid('tech'), 'forgot to check in'));
select matches(tests.race_result('race_b'), '^error:.*must leave the time entry closed', 'race 5: inserting an open entry during the termination is refused');
select extensions.dblink_exec('race_b', 'commit');
select extensions.dblink_exec('race_a', 'commit');
-- And after the termination committed, in the other order.
select tests.race_begin('race_b', 'admin');
select extensions.dblink_send_query('race_b', format(
  'update public.time_entries set check_out_at = null, edit_reason = %L where project_id = %L returning id::text', 'reopen later', tests.rid('p5')));
select matches(tests.race_result('race_b'), '^error:.*must leave the time entry closed', 'race 5: reopening after the termination is refused');
select extensions.dblink_exec('race_b', 'commit');
select isnt((select ended_at from public.project_members where project_id = tests.rid('p5')), null, 'race 5: the assignment is ended');
select is((select count(*) from public.time_entries where project_id = tests.rid('p5') and check_out_at is null), 0::bigint,
  'race 5: no open entry on the ended assignment');

select extensions.dblink_disconnect('race_a');
select extensions.dblink_disconnect('race_b');
select tests.race_cleanup();
select is((select count(*) from auth.users where id in (tests.rid('admin'), tests.rid('tech'))), 0::bigint, 'race fixtures removed');

select * from finish();
