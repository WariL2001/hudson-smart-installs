-- RPCs, triggers, audit, purge and bootstrap (design/PORTAL_PLAN.md sections 1 and 2).
begin;
select no_plan();

select tests.seed();

-- A visit for tech A today (America/New_York), for the check-in link.
insert into public.visits (id, project_id, technician_id, starts_at, ends_at)
values ('00000000-0000-4000-e000-0000000000aa', tests.id('project_1'), tests.id('tech_a'), now(), now() + interval '2 hours');

-- =====================================================================================================
-- check_in: server time, one open entry, assigned projects only
-- =====================================================================================================
select ok(
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname in ('check_in', 'check_out')
                and ('timestamptz'::regtype = any (p.proargtypes) or 'timestamp'::regtype = any (p.proargtypes))),
  'check_in/check_out take no time argument: the client cannot pick a time');

select tests.as_user('tech_a');
select lives_ok($$ select public.check_in(tests.id('project_1'), 40.717812, -74.043112, 12) $$, 'tech A: check in on the assigned project');
select is((select check_in_at from public.time_entries where check_out_at is null), now(), 'check_in_at is the server time (now())');
select is((select visit_id from public.time_entries where check_out_at is null), '00000000-0000-4000-e000-0000000000aa'::uuid, 'check-in is linked to today''s visit');
select is((select check_in_lat from public.time_entries where check_out_at is null), 40.717812::numeric, 'location stored when given');
select throws_ok($$ select public.check_in(tests.id('project_1')) $$, '23505', null, 'tech A: a second check-in is refused while one is open');
select throws_ok($$ select public.check_in(tests.id('project_2')) $$, '42501', null, 'tech A: cannot check in on an unassigned project');
select throws_ok($$ select public.check_in(tests.id('project_1'), 40.7, null) $$, '22023', null, 'latitude without longitude is refused');
reset role;

select tests.as_user('tech_c');
select throws_ok($$ select public.check_in(tests.id('project_1')) $$, '42501', null, 'tech C (ended): cannot check in');
reset role;
select tests.as_user('inactive');
select throws_ok($$ select public.check_in(tests.id('project_1')) $$, '42501', null, 'inactive: cannot check in');
reset role;
select tests.as_user('tech_a', 'aal1', null, 's_tech_a_idle');
select throws_ok($$ select public.check_in(tests.id('project_1')) $$, '42501', null, 'idle session: cannot check in');
reset role;

-- Admins cannot open entries at all (0003); the unique index still backs "one open entry" for any
-- other writer (here a fixture insert as postgres).
select tests.as_admin();
select throws_ok(
  $$ insert into public.time_entries (project_id, technician_id, check_in_at, edit_reason)
     values (tests.id('project_1'), tests.id('tech_a'), now() - interval '1 hour', 'manual') $$,
  '23514', null, 'admin cannot insert an open entry');
reset role;
select set_config('portal.purge', 'on', true);
select throws_ok(
  $$ insert into public.time_entries (project_id, technician_id, check_in_at)
     values (tests.id('project_1'), tests.id('tech_a'), now() - interval '1 hour') $$,
  '23505', null, 'one open entry per technician (unique index) for any writer');
select set_config('portal.purge', 'off', true);

-- =====================================================================================================
-- check_out
-- =====================================================================================================
-- Move the open entry 3 hours back (now() is fixed inside this transaction).
select set_config('portal.purge', 'on', true);
update public.time_entries set check_in_at = now() - interval '3 hours'
 where technician_id = tests.id('tech_a') and check_out_at is null;
select set_config('portal.purge', 'off', true);

create temp table open_a as
  select id from public.time_entries where technician_id = tests.id('tech_a') and check_out_at is null;
grant select on open_a to authenticated;

select tests.as_user('tech_a', 'aal1', null, 's_tech_a_old');
select throws_ok($$ select public.check_out((select id from open_a)) $$, '42501', null, 'session older than 30 days: cannot check out');
reset role;

select tests.as_user('tech_b');
select throws_ok($$ select public.check_out((select id from open_a)) $$, 'P0002', null, 'tech B cannot check out tech A''s entry');
reset role;
select is((select check_out_at from public.time_entries where id = (select id from open_a)), null::timestamptz, 'tech A''s entry is untouched by tech B');

select tests.as_user('tech_a');
select lives_ok($$ select public.check_out((select id from open_a), 40.718001, -74.043002, 9) $$, 'tech A: check out');
select is((select check_out_at from public.time_entries where id = (select id from open_a)), now(), 'check_out_at is the server time');
select is((select count(*) from public.time_entries where check_out_at is null), 0::bigint, 'tech A: no open entry left');
select throws_ok($$ select public.check_out('00000000-0000-4000-f000-0000000000ee') $$, 'P0002', null, 'tech A: check out of an unknown entry fails');
reset role;

-- A deactivated technician cannot check out; the open entry stays for the admin.
select tests.as_user('inactive');
select throws_ok($$ select public.check_out(tests.id('entry_inactive_open')) $$, '42501', null, 'inactive: check_out fails');
reset role;
select is((select check_out_at from public.time_entries where id = tests.id('entry_inactive_open')), null::timestamptz, 'inactive: the open entry is still open');

-- =====================================================================================================
-- set_project_status: in_progress or completed only, assigned projects only, audited
-- =====================================================================================================
select tests.as_user('tech_a');
select lives_ok($$ select public.set_project_status(tests.id('project_1'), 'in_progress') $$, 'tech A: can set in_progress');
select lives_ok($$ select public.set_project_status(tests.id('project_1'), 'completed') $$, 'tech A: can set completed');
select throws_ok($$ select public.set_project_status(tests.id('project_1'), 'cancelled') $$, '42501', null, 'tech A: cannot set cancelled');
select throws_ok($$ select public.set_project_status(tests.id('project_1'), 'lead') $$, '42501', null, 'tech A: cannot set lead');
select throws_ok($$ select public.set_project_status(tests.id('project_2'), 'completed') $$, '42501', null, 'tech A: cannot change an unassigned project');
reset role;
select is((select status::text from public.projects where id = tests.id('project_1')), 'completed', 'project status changed');
select is((select title from public.projects where id = tests.id('project_1')), '4 cameras + NVR', 'nothing else changed');
select ok(exists (select 1 from public.audit_log where table_name = 'projects' and row_id = tests.id('project_1')::text
                    and actor_id = tests.id('tech_a') and new ->> 'status' = 'completed'), 'status change is audited with the technician as actor');
select tests.as_user('tech_c');
select throws_ok($$ select public.set_project_status(tests.id('project_1'), 'in_progress') $$, '42501', null, 'tech C (ended): cannot change status');
reset role;

-- =====================================================================================================
-- project_team: current, active members; name and color only
-- =====================================================================================================
select tests.as_user('tech_a');
select results_eq($$ select id from public.project_team(tests.id('project_1')) $$, $$ values (tests.id('tech_a')) $$,
  'project_team: current active members only (not ended, not inactive)');
reset role;
select is(
  (select pg_get_function_result('public.project_team(uuid)'::regprocedure)),
  'TABLE(id uuid, full_name text, calendar_color text)', 'project_team returns no phone or email');
select tests.as_user('tech_b');
select throws_ok($$ select * from public.project_team(tests.id('project_1')) $$, '42501', null, 'tech B: cannot list another project''s team');
reset role;

-- =====================================================================================================
-- hours_report
-- =====================================================================================================
create temp table r_range as
  select ((now() at time zone 'America/New_York')::date - 10) as d_from, ((now() at time zone 'America/New_York')::date + 1) as d_to;
grant select on r_range to authenticated;

select tests.as_user('tech_b');
select is_empty(
  $$ select 1 from public.hours_report((select d_from from r_range), (select d_to from r_range), tests.id('tech_a'))
     where technician_id is distinct from tests.id('tech_b') and kind in ('entry', 'open', 'total_technician') $$,
  'tech B asking for tech A''s hours gets only their own');
select is(
  (select hours from public.hours_report((select d_from from r_range), (select d_to from r_range)) where kind = 'total_technician'),
  3.00::numeric, 'tech B: total hours');
reset role;

select tests.as_user('tech_c');
select results_eq(
  $$ select entry_id, project_title from public.hours_report((select d_from from r_range), (select d_to from r_range)) where kind = 'entry' $$,
  $$ values (tests.id('entry_c'), '4 cameras + NVR') $$,
  'tech C (ended): keeps own hours, with the project title only');
reset role;

select tests.as_admin();
select ok(exists (select 1 from public.hours_report((select d_from from r_range), (select d_to from r_range))
                  where kind = 'open' and entry_id = tests.id('entry_inactive_open')), 'admin: open entries are listed');
select ok(not exists (select 1 from public.hours_report((select d_from from r_range), (select d_to from r_range))
                      where kind = 'total_technician' and technician_id = tests.id('inactive')), 'admin: open entries are not summed');
select is((select count(distinct technician_id)::int from public.hours_report((select d_from from r_range), (select d_to from r_range)) where kind = 'entry'),
  3, 'admin: every technician''s closed entries');
reset role;

select tests.as_user('inactive');
select throws_ok($$ select * from public.hours_report(current_date - 7, current_date) $$, '42501', null, 'inactive: no hours report');
reset role;

-- =====================================================================================================
-- Ending an assignment: refused with an open entry; cancels future visits; keeps hours
-- =====================================================================================================
select tests.as_user('tech_a');
select public.check_in(tests.id('project_1'));
reset role;
select tests.as_admin();
select throws_ok(
  $$ update public.project_members set ended_at = now() where project_id = tests.id('project_1') and technician_id = tests.id('tech_a') $$,
  'P0001', null, 'ending an assignment is refused while the technician is checked in');
reset role;
select tests.as_admin();
select public.void_time_entry((select id from public.time_entries where technician_id = tests.id('tech_a') and check_out_at is null), 'test: clear the open entry');
reset role;

select tests.as_admin();
select lives_ok(
  $$ update public.project_members set ended_at = now() where project_id = tests.id('project_1') and technician_id = tests.id('tech_a') $$,
  'admin: ends tech A''s assignment');
reset role;
select is((select status::text from public.visits where id = tests.id('visit_a_p1')), 'cancelled', 'future scheduled visit cancelled');
select is((select ended_by from public.project_members where project_id = tests.id('project_1') and technician_id = tests.id('tech_a')), tests.id('admin'), 'ended_by recorded');
select tests.as_user('tech_a');
select is(tests.n('projects'), 0::bigint, 'tech A after the end: project gone');
select is(tests.n('clients'), 0::bigint, 'tech A after the end: client contacts gone');
select is(tests.n('visits'), 0::bigint, 'tech A after the end: visits gone');
select cmp_ok(tests.n('time_entries'), '>=', 2::bigint, 'tech A after the end: own entries kept');
select ok(exists (select 1 from public.hours_report((select d_from from r_range), (select d_to from r_range)) where kind = 'entry'), 'tech A after the end: hours_report still lists own entries');
reset role;
select tests.as_admin();
select lives_ok(
  $$ update public.project_members set ended_at = null where project_id = tests.id('project_1') and technician_id = tests.id('tech_a') $$,
  'admin: reassigns tech A');
reset role;
select tests.as_user('tech_a');
select is(tests.n('projects'), 1::bigint, 'tech A after reassignment: project visible again');
reset role;
select throws_ok(
  $$ insert into public.visits (project_id, technician_id, starts_at, ends_at) values (tests.id('project_1'), tests.id('tech_c'), now() + interval '1 day', now() + interval '1 day 1 hour') $$,
  '23503', null, 'a scheduled visit needs a current assignment');

-- =====================================================================================================
-- Admin corrections need a reason
-- =====================================================================================================
select tests.as_admin();
select throws_ok($$ update public.time_entries set check_out_at = check_out_at + interval '15 minutes' where id = tests.id('entry_b') $$,
  '23514', null, 'admin edit without a reason is refused');
select lives_ok($$ update public.time_entries set check_out_at = check_out_at + interval '15 minutes', edit_reason = 'forgot to check out' where id = tests.id('entry_b') $$,
  'admin edit with a reason');
select is((select edited_by from public.time_entries where id = tests.id('entry_b')), tests.id('admin'), 'edited_by set by the trigger');
select throws_ok($$ update public.time_entries set check_out_at = check_out_at + interval '5 minutes', edit_reason = 'forgot to check out' where id = tests.id('entry_b') $$,
  '23514', null, 'a second edit needs a new reason');
select lives_ok($$ update public.time_entries set check_out_at = now(), edit_reason = 'closed by admin: left device at home' where id = tests.id('entry_inactive_open') $$,
  'admin closes the deactivated technician''s open entry with a reason');
select lives_ok($$ update public.time_entries set check_in_lat = 40.711111, check_in_lng = -74.011111, edit_reason = 'location fix' where id = tests.id('entry_b') $$,
  'admin location edit (for the audit test)');
reset role;

-- =====================================================================================================
-- Location retention: 90-day purge
-- =====================================================================================================
select set_config('portal.purge', 'on', true);
update public.time_entries
   set check_in_at = now() - interval '91 days', check_out_at = now() - interval '91 days' + interval '2 hours',
       check_in_lat = 40.733333, check_in_lng = -74.033333, check_out_lat = 40.733334, check_out_lng = -74.033334
 where id = tests.id('entry_c');
select set_config('portal.purge', 'off', true);
select is(private.purge_old_locations(), 1, 'purge clears entries older than 90 days');
select ok((select check_in_lat is null and check_in_lng is null and check_out_lat is null and check_out_lng is null
             and check_in_accuracy_m is null and check_out_accuracy_m is null
           from public.time_entries where id = tests.id('entry_c')), 'old entry: all six location columns cleared');
select is((select check_in_at from public.time_entries where id = tests.id('entry_c')), now() - interval '91 days', 'old entry: times kept');
select is((select check_in_lat from public.time_entries where id = tests.id('entry_a')), 40.7178::numeric, 'recent entry: location kept');
select is((select count(*) from cron.job where jobname = 'portal-purge-old-locations' and schedule = '15 7 * * *'), 1::bigint, 'nightly purge job is scheduled');

-- =====================================================================================================
-- audit_log never holds a location (after check-in, check-out, admin edit and purge)
-- =====================================================================================================
select is(
  (select count(*) from public.audit_log
    where table_name = 'time_entries'
      and (coalesce(old, '{}') ?| array['check_in_lat','check_in_lng','check_in_accuracy_m','check_out_lat','check_out_lng','check_out_accuracy_m']
        or coalesce(new, '{}') ?| array['check_in_lat','check_in_lng','check_in_accuracy_m','check_out_lat','check_out_lng','check_out_accuracy_m'])),
  0::bigint, 'audit_log: no location keys');
select ok(
  not exists (select 1 from public.audit_log a
              where a.old::text ~ '(40\.71|40\.73|-74\.0[134])' or a.new::text ~ '(40\.71|40\.73|-74\.0[134])'),
  'audit_log: no coordinate values anywhere');
select ok(exists (select 1 from public.audit_log where table_name = 'time_entries' and action = 'insert' and (new ->> 'location_changed')::boolean),
  'audit_log: check-in with location records location_changed only');
select ok(exists (select 1 from public.audit_log where table_name = 'time_entries' and action = 'update'
                    and row_id = tests.id('entry_c')::text and (new ->> 'location_changed')::boolean),
  'audit_log: the purge records location_changed only');

-- =====================================================================================================
-- Profiles: created by invitation, email copied from auth.users
-- =====================================================================================================
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-4000-a000-0000000000ff', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'new.tech@example.test', '{"full_name": "New Tech"}');
select results_eq(
  $$ select full_name, email, role::text, active from public.profiles where id = '00000000-0000-4000-a000-0000000000ff' $$,
  $$ values ('New Tech', 'new.tech@example.test', 'technician', true) $$,
  'an invited user gets a technician profile');
update auth.users set email = 'tech.b.new@example.test' where id = tests.id('tech_b');
select is((select email from public.profiles where id = tests.id('tech_b')), 'tech.b.new@example.test', 'profile email follows auth.users');

-- =====================================================================================================
-- bootstrap_admin
-- =====================================================================================================
select tests.as_user('tech_a');
select throws_ok($$ select private.bootstrap_admin('tech_a@example.test') $$, '42501', null, 'authenticated cannot run bootstrap_admin');
reset role;
set local role service_role;
select throws_ok($$ select private.bootstrap_admin('tech_a@example.test') $$, '42501', null, 'service_role cannot run bootstrap_admin');
reset role;
select throws_ok($$ select private.bootstrap_admin('tech_a@example.test') $$, '42501', 'an active admin already exists', 'bootstrap fails once an active admin exists');

-- Fresh database: no admin yet.
select set_config('request.jwt.claims', '', true);
select set_config('portal.bootstrap', 'on', true);
update public.profiles set role = 'technician' where id = tests.id('admin');
select set_config('portal.bootstrap', 'off', true);
select is(private.bootstrap_admin('  Tech.B.New@Example.test '), tests.id('tech_b'), 'bootstrap on a database without an admin (email matched case-insensitively)');
select is((select role::text from public.profiles where id = tests.id('tech_b')), 'admin', 'bootstrap made the profile an admin');
select ok(exists (select 1 from public.audit_log where table_name = 'profiles' and row_id = tests.id('tech_b')::text
                    and action = 'update' and new ->> 'role' = 'admin'), 'bootstrap is written to audit_log');
select throws_ok($$ select private.bootstrap_admin('tech_a@example.test') $$, '42501', 'an active admin already exists', 'a second bootstrap fails');
select is((select current_setting('portal.bootstrap', true)), 'off', 'bootstrap flag is off after the call');

select * from finish();
rollback;
