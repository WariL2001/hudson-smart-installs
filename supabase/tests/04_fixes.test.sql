-- Review round 2 fixes (0002_portal_fixes.sql): hours totals from raw seconds, and voiding entries.
-- The concurrency fix is tested in 05_concurrency.test.sql (it needs committed data and two sessions).
begin;
select no_plan();

select tests.seed();

-- =====================================================================================================
-- hours_report: totals are summed from raw seconds, never from rounded entry hours
-- =====================================================================================================
-- Week 2026-W45 (Monday 2026-11-02, New York): tech A six 10-minute entries, tech C three 25-minute
-- entries, both on project_1. Week 2026-W46 (Monday 2026-11-09): tech A one 7-minute entry.
select set_config('portal.purge', 'on', true); -- fixture rows without the correction rule
insert into public.time_entries (project_id, technician_id, check_in_at, check_out_at)
select tests.id('project_1'), tests.id('tech_a'),
       timestamptz '2026-11-02 09:00 America/New_York' + k * interval '20 minutes',
       timestamptz '2026-11-02 09:10 America/New_York' + k * interval '20 minutes'
  from generate_series(0, 5) as k;
insert into public.time_entries (project_id, technician_id, check_in_at, check_out_at)
select tests.id('project_1'), tests.id('tech_c'),
       timestamptz '2026-11-02 13:00 America/New_York' + k * interval '30 minutes',
       timestamptz '2026-11-02 13:25 America/New_York' + k * interval '30 minutes'
  from generate_series(0, 2) as k;
insert into public.time_entries (project_id, technician_id, check_in_at, check_out_at)
values (tests.id('project_1'), tests.id('tech_a'),
        timestamptz '2026-11-09 08:00 America/New_York', timestamptz '2026-11-09 08:07 America/New_York');
select set_config('portal.purge', 'off', true);

select tests.as_admin();
create temp table hr as select * from public.hours_report('2026-11-02', '2026-11-09');

-- The example from the review: six 10-minute entries are exactly 1.00 h.
select results_eq(
  $$ select seconds, hours from public.hours_report('2026-11-02', '2026-11-02', tests.id('tech_a')) where kind = 'total_technician' $$,
  $$ values (3600::numeric, 1.00::numeric) $$,
  'six 10-minute entries: total 3600 s = 1.00 h (per-entry rounding gave 1.02)');
select is(
  (select sum(hours) from public.hours_report('2026-11-02', '2026-11-02', tests.id('tech_a')) where kind = 'entry'),
  1.02::numeric, 'the per-entry display hours (0.17 each) would add up to 1.02: totals never use them');
select is((select count(*) from public.hours_report('2026-11-02', '2026-11-02', tests.id('tech_a')) where kind = 'entry' and seconds = 600), 6::bigint,
  'each 10-minute entry carries exactly 600 s');

-- Technician totals.
select results_eq(
  $$ select seconds, hours from hr where kind = 'total_technician' and technician_id = tests.id('tech_a') $$,
  $$ values (4020::numeric, 1.12::numeric) $$, 'tech A total: 4020 s = 1.12 h (1.1167 rounded once)');
select results_eq(
  $$ select seconds, hours from hr where kind = 'total_technician' and technician_id = tests.id('tech_c') $$,
  $$ values (4500::numeric, 1.25::numeric) $$, 'tech C total: three 25-minute entries = 1.25 h (per-entry rounding gave 1.26)');
-- Project total.
select results_eq(
  $$ select seconds, hours from hr where kind = 'total_project' and project_id = tests.id('project_1') $$,
  $$ values (8520::numeric, 2.37::numeric) $$, 'project_1 total: 8520 s = 2.37 h (per-entry rounding gave 2.40)');
-- Weekly totals.
select results_eq(
  $$ select iso_week, seconds, hours from hr where kind = 'total_week' order by iso_week $$,
  $$ values ('2026-W45', 8100::numeric, 2.25::numeric), ('2026-W46', 420::numeric, 0.12::numeric) $$,
  'weekly totals: W45 = 2.25 h (per-entry rounding gave 2.28), W46 = 0.12 h');
-- Every total equals the sum of its entries' raw seconds.
select is(
  (select count(*) from hr t where t.kind = 'total_technician'
     and t.seconds <> (select sum(e.seconds) from hr e where e.kind = 'entry' and e.technician_id = t.technician_id)),
  0::bigint, 'every technician total = sum of raw entry seconds');
select is(
  (select count(*) from hr t where t.kind = 'total_week'
     and t.seconds <> (select sum(e.seconds) from hr e where e.kind = 'entry' and e.iso_week = t.iso_week)),
  0::bigint, 'every weekly total = sum of raw entry seconds');
reset role;

-- The technician sees the same exact total for their own hours.
select tests.as_user('tech_a');
select results_eq(
  $$ select hours from public.hours_report('2026-11-02', '2026-11-02') where kind = 'total_technician' $$,
  $$ values (1.00::numeric) $$, 'tech A (own report): 1.00 h');
reset role;

-- =====================================================================================================
-- Voiding time entries: no direct delete for anyone; void_time_entry needs a reason; audit keeps it
-- =====================================================================================================
select ok(not has_table_privilege('authenticated', 'public.time_entries', 'delete'), 'authenticated has no delete privilege on time_entries');
select is_empty($$ select 1 from pg_policies where schemaname = 'public' and tablename = 'time_entries' and cmd in ('DELETE', 'ALL') $$,
  'no delete policy on time_entries');

select tests.as_admin();
select throws_ok($$ delete from public.time_entries where id = tests.id('entry_b') $$, '42501', null, 'admin aal2: direct delete denied');
reset role;
set local role service_role;
select throws_ok($$ delete from public.time_entries where id = tests.id('entry_b') $$, '42501',
  'time entries are voided with void_time_entry(entry_id, reason), not deleted', 'service_role: direct delete denied by the guard');
reset role;
select throws_ok($$ delete from public.time_entries where id = tests.id('entry_b') $$, '42501',
  'time entries are voided with void_time_entry(entry_id, reason), not deleted', 'postgres (SQL Editor): direct delete denied by the guard');

select tests.as_user('tech_b');
select throws_ok($$ select public.void_time_entry(tests.id('entry_b'), 'mine') $$, '42501', null, 'technician cannot void, even their own entry');
reset role;
select tests.as_user('admin', 'aal1');
select throws_ok($$ select public.void_time_entry(tests.id('entry_b'), 'x') $$, '42501', null, 'admin aal1 cannot void');
reset role;
select tests.as_user('admin', 'aal2', interval '13 hours');
select throws_ok($$ select public.void_time_entry(tests.id('entry_b'), 'x') $$, '42501', null, 'admin with stale TOTP cannot void');
reset role;

select tests.as_admin();
select throws_ok($$ select public.void_time_entry(tests.id('entry_b'), null) $$, '23514', null, 'void without a reason refused');
select throws_ok($$ select public.void_time_entry(tests.id('entry_b'), '   ') $$, '23514', null, 'void with a blank reason refused');
select throws_ok($$ select public.void_time_entry('00000000-0000-4000-f000-0000000000ff', 'x') $$, 'P0002', null, 'void of an unknown entry refused');
select lives_ok($$ select public.void_time_entry(tests.id('entry_b'), '  duplicate entry, tech checked in twice  ') $$, 'admin aal2 voids with a reason');
select is_empty($$ select 1 from public.time_entries where id = tests.id('entry_b') $$, 'voided entry is gone');
select is_empty($$ select 1 from public.hours_report(current_date - 10, current_date + 1) where entry_id = tests.id('entry_b') $$, 'voided entry is out of hours_report');
reset role;

select results_eq(
  $$ select actor_id, action, new ->> 'void_reason', (old ->> 'technician_id')::uuid
       from public.audit_log where table_name = 'time_entries' and row_id = tests.id('entry_b')::text and action = 'delete' $$,
  $$ values (tests.id('admin'), 'delete', 'duplicate entry, tech checked in twice', tests.id('tech_b')) $$,
  'audit_log keeps the actor, the entry (old row) and the trimmed reason');
select ok(
  (select not (old ?| array['check_in_lat','check_in_lng','check_in_accuracy_m','check_out_lat','check_out_lng','check_out_accuracy_m'])
     from public.audit_log where table_name = 'time_entries' and row_id = tests.id('entry_b')::text and action = 'delete'),
  'the void audit row holds no location');
select is(current_setting('portal.void_reason', true), '', 'the reason flag is cleared after the void');
select throws_ok($$ delete from public.time_entries where id = tests.id('entry_a') $$, '42501', null, 'a direct delete right after a void is still denied');

-- Voiding a voided entry's audit row is impossible: audit_log stays read-only.
select tests.as_admin();
select throws_ok($$ delete from public.audit_log where row_id = tests.id('entry_b')::text $$, '42501', null, 'the void record cannot be deleted');
select throws_ok($$ update public.audit_log set new = '{}' where row_id = tests.id('entry_b')::text $$, '42501', null, 'the void record cannot be edited');
reset role;

select * from finish();
rollback;
