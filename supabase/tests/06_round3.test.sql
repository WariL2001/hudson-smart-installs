-- Review round 3 (0003_portal_fixes.sql): admin corrections stay closed, check_out by entry id with
-- idempotent retries, visits are cancelled and never deleted. The two-session race for admin
-- corrections is in 05_concurrency.test.sql.
begin;
select no_plan();

select tests.seed();

-- =====================================================================================================
-- 1. Only check_in opens entries
-- =====================================================================================================
-- tech C's entry_c is on an ended assignment (project_1).
select tests.as_admin();
select throws_ok(
  $$ update public.time_entries set check_out_at = null, edit_reason = 'reopen' where id = tests.id('entry_c') $$,
  '23514', null, 'admin cannot reopen an entry on an ended assignment');
select throws_ok(
  $$ update public.time_entries set check_out_at = null, edit_reason = 'reopen' where id = tests.id('entry_a') $$,
  '23514', null, 'admin cannot reopen an entry on a current assignment either');
select throws_ok(
  $$ insert into public.time_entries (project_id, technician_id, check_in_at, edit_reason)
     values (tests.id('project_1'), tests.id('tech_c'), now() - interval '2 hours', 'forgot to check in') $$,
  '23514', null, 'admin cannot insert an open entry');
-- Editing an open entry must close it.
select throws_ok(
  $$ update public.time_entries set check_in_at = check_in_at - interval '10 minutes', edit_reason = 'started earlier'
      where id = tests.id('entry_inactive_open') $$,
  '23514', null, 'admin cannot edit an open entry and leave it open');
select lives_ok(
  $$ update public.time_entries set check_in_at = check_in_at - interval '10 minutes', check_out_at = now(), edit_reason = 'started earlier, closed by admin'
      where id = tests.id('entry_inactive_open') $$,
  'admin can correct an open entry by closing it');
select lives_ok(
  $$ insert into public.time_entries (project_id, technician_id, check_in_at, check_out_at, edit_reason)
     values (tests.id('project_1'), tests.id('tech_c'), now() - interval '6 days', now() - interval '6 days' + interval '3 hours', 'missed entry, from paper log') $$,
  'admin can add a closed entry, even on an ended assignment (history)');
select lives_ok(
  $$ update public.time_entries set check_out_at = check_out_at + interval '15 minutes', edit_reason = 'left later' where id = tests.id('entry_c') $$,
  'admin can correct a closed entry on an ended assignment and keep it closed');
reset role;
select is(
  (select count(*) from public.time_entries te join public.project_members pm using (project_id, technician_id)
    where te.check_out_at is null and pm.ended_at is not null),
  0::bigint, 'no open entry on an ended assignment');
select is((select count(*) from public.time_entries where check_out_at is null), 0::bigint, 'no open entry at all: only check_in opens them');

-- =====================================================================================================
-- 2. check_out(entry_id): that entry only; a delayed retry never touches the next shift
-- =====================================================================================================
create temp table shift (n int, id uuid);
grant select, insert on shift to authenticated;

select tests.as_user('tech_a');
insert into shift select 1, (public.check_in(tests.id('project_1'), 40.711111, -74.011111, 5)).id;
reset role;
-- Shift 1 started 4 hours ago (now() is fixed in this transaction).
select set_config('portal.purge', 'on', true);
update public.time_entries set check_in_at = now() - interval '4 hours' where id = (select id from shift where n = 1);
select set_config('portal.purge', 'off', true);

select tests.as_user('tech_a');
create temp table first_result as select * from public.check_out((select id from shift where n = 1), 40.722222, -74.022222, 7);
select is((select check_out_at from first_result), now(), 'shift 1 checked out');
-- The response was lost; the technician starts shift 2.
insert into shift select 2, (public.check_in(tests.id('project_1'))).id;
select is((select check_out_at from public.time_entries where id = (select id from shift where n = 2)), null::timestamptz, 'shift 2 is open');
reset role;
create temp table audit_before as select count(*) as n from public.audit_log where table_name = 'time_entries';
select tests.as_user('tech_a');
-- The delayed retry of shift 1's checkout arrives, with different coordinates.
create temp table retry_result as select * from public.check_out((select id from shift where n = 1), 40.799999, -74.099999, 50);
reset role;

select is((select id from retry_result), (select id from shift where n = 1), 'the retry returns shift 1');
select ok(
  (select r.check_out_at = f.check_out_at and r.check_out_lat = f.check_out_lat and r.check_out_lng = f.check_out_lng
          and r.check_out_accuracy_m = f.check_out_accuracy_m
     from retry_result r, first_result f),
  'the retry returns the original result (time and location)');
select results_eq(
  $$ select check_out_lat, check_out_lng from public.time_entries where id = (select id from shift where n = 1) $$,
  $$ values (40.722222::numeric, -74.022222::numeric) $$, 'shift 1 keeps the first checkout''s location');
select is((select check_out_at from public.time_entries where id = (select id from shift where n = 2)), null::timestamptz,
  'shift 2 stays open after the delayed retry');
select is((select count(*) from public.time_entries where technician_id = tests.id('tech_a') and check_out_at is null), 1::bigint,
  'tech A still has exactly one open entry (shift 2)');
select is((select count(*) from public.audit_log where table_name = 'time_entries'), (select n from audit_before),
  'the retry wrote nothing (no new time entry audit rows)');

select tests.as_user('tech_b');
select throws_ok($$ select public.check_out((select id from shift where n = 2)) $$, 'P0002', null, 'tech B cannot check out tech A''s shift');
reset role;
select is((select check_out_at from public.time_entries where id = (select id from shift where n = 2)), null::timestamptz, 'shift 2 still open after tech B''s attempt');
select ok(
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname = 'check_out' and p.pronargs = 3),
  'the old check_out(lat, lng, accuracy) without an entry id is gone');

-- =====================================================================================================
-- 3. Visits are never deleted, only cancelled
-- =====================================================================================================
-- A visit today for tech B on project_2, with one closed and one open linked entry.
insert into public.visits (id, project_id, technician_id, starts_at, ends_at)
values ('00000000-0000-4000-e000-0000000000bb', tests.id('project_2'), tests.id('tech_b'), now() - interval '1 day', now() - interval '1 day' + interval '4 hours');
select set_config('portal.purge', 'on', true);
update public.time_entries set visit_id = '00000000-0000-4000-e000-0000000000bb' where id = tests.id('entry_b');
insert into public.time_entries (id, project_id, technician_id, visit_id, check_in_at)
values ('00000000-0000-4000-f000-0000000000bb', tests.id('project_2'), tests.id('tech_b'), '00000000-0000-4000-e000-0000000000bb', now() - interval '1 hour');
select set_config('portal.purge', 'off', true);

select ok(not has_table_privilege('authenticated', 'public.visits', 'delete'), 'authenticated has no delete privilege on visits');
select is_empty($$ select 1 from pg_policies where schemaname = 'public' and tablename = 'visits' and cmd in ('DELETE', 'ALL') $$, 'no delete policy on visits');

select tests.as_admin();
select throws_ok($$ delete from public.visits where id = '00000000-0000-4000-e000-0000000000bb' $$, '42501', null, 'admin aal2: delete refused');
reset role;
set local role service_role;
select throws_ok($$ delete from public.visits where id = '00000000-0000-4000-e000-0000000000bb' $$, '42501',
  'visits are never deleted: set status = ''cancelled''', 'service_role: delete refused by the guard');
reset role;
select throws_ok($$ delete from public.visits where id = tests.id('visit_c_p1') $$, '42501',
  'visits are never deleted: set status = ''cancelled''', 'postgres (SQL Editor): delete refused by the guard');
select tests.as_user('tech_b');
select throws_ok($$ delete from public.visits $$, '42501', null, 'technician: delete refused');
reset role;

select tests.as_admin();
select lives_ok($$ update public.visits set status = 'cancelled' where id = '00000000-0000-4000-e000-0000000000bb' $$,
  'admin cancels a visit that has a closed and an open linked entry');
reset role;
select is((select status::text from public.visits where id = '00000000-0000-4000-e000-0000000000bb'), 'cancelled', 'visit is cancelled');
select results_eq(
  $$ select id, visit_id, check_out_at is null from public.time_entries where visit_id = '00000000-0000-4000-e000-0000000000bb' order by check_in_at $$,
  $$ values (tests.id('entry_b'), '00000000-0000-4000-e000-0000000000bb'::uuid, false),
            ('00000000-0000-4000-f000-0000000000bb'::uuid, '00000000-0000-4000-e000-0000000000bb'::uuid, true) $$,
  'linked entries keep their visit link; the closed one stays closed and the open one stays open');
-- The technician can still check out of the open entry after the visit was cancelled.
select tests.as_user('tech_b');
select is((public.check_out('00000000-0000-4000-f000-0000000000bb')).id, '00000000-0000-4000-f000-0000000000bb'::uuid, 'tech B checks out after the visit was cancelled');
reset role;
select is((select count(*) from public.visits), 4::bigint, 'no visit was deleted');

select * from finish();
rollback;
