-- hours_report and project_team are security definer (design/PORTAL_PLAN.md section 2, "Why two read
-- functions are security definer"). These tests pin down both halves of that decision:
--   1. what invoker would break (a technician keeps their hours after an assignment ends; a team
--      lists colleagues), and
--   2. that a technician can never get another technician's hours or team data through them.
begin;
select no_plan();

select tests.seed();
-- tech B also works on project_1 now (current assignment, active), with one closed entry there.
insert into public.project_members (project_id, technician_id) values (tests.id('project_1'), tests.id('tech_b'));
select set_config('portal.purge', 'on', true);
insert into public.time_entries (id, project_id, technician_id, check_in_at, check_out_at)
values ('00000000-0000-4000-f000-0000000000b1', tests.id('project_1'), tests.id('tech_b'),
        now() - interval '1 day 4 hours', now() - interval '1 day 2 hours');
select set_config('portal.purge', 'off', true);

create temp table r as
  select ((now() at time zone 'America/New_York')::date - 10) as d_from, ((now() at time zone 'America/New_York')::date + 1) as d_to;
grant select on r to authenticated;

select ok(
  (select bool_and(p.prosecdef) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('hours_report', 'project_team')),
  'hours_report and project_team are security definer');

-- =====================================================================================================
-- 1. What invoker would break
-- =====================================================================================================
select tests.as_user('tech_a');
select results_eq(
  $$ select id from public.project_team(tests.id('project_1')) order by full_name $$,
  $$ values (tests.id('tech_a')), (tests.id('tech_b')) $$,
  'project_team lists colleagues (under invoker RLS a technician sees only their own profile row)');
reset role;

select tests.as_user('tech_c');
select is(tests.n('projects'), 0::bigint, 'tech C (ended) cannot read project_1 through RLS ...');
select results_eq(
  $$ select entry_id, project_title from public.hours_report((select d_from from r), (select d_to from r)) where kind = 'entry' $$,
  $$ values (tests.id('entry_c'), '4 cameras + NVR') $$,
  '... but hours_report still returns their own entry with the project title');
reset role;

-- =====================================================================================================
-- 2. hours_report: own rows only, whatever the arguments
-- =====================================================================================================
-- tech B asks for tech A by id, for project_1 (shared with A), and with no filter.
select tests.as_user('tech_b');
select is_empty(
  $$ select 1 from public.hours_report((select d_from from r), (select d_to from r), tests.id('tech_a'))
      where kind in ('entry', 'open') and technician_id <> tests.id('tech_b') $$,
  'tech B: p_technician_id = tech A returns no tech A row');
select results_eq(
  $$ select entry_id from public.hours_report((select d_from from r), (select d_to from r), tests.id('tech_a'), tests.id('project_1'))
      where kind in ('entry', 'open') $$,
  $$ values ('00000000-0000-4000-f000-0000000000b1'::uuid) $$,
  'tech B: tech A + shared project_1 returns only tech B''s own entry there');
select results_eq(
  $$ select entry_id from public.hours_report((select d_from from r), (select d_to from r)) where kind in ('entry', 'open') order by check_in_at $$,
  $$ values (tests.id('entry_b')), ('00000000-0000-4000-f000-0000000000b1'::uuid) $$,
  'tech B: no filter returns exactly tech B''s two entries');
select is(
  (select array_agg(distinct technician_id) from public.hours_report((select d_from from r), (select d_to from r)) where technician_id is not null),
  array[tests.id('tech_b')], 'tech B: every row that names a technician names tech B');
-- Totals must not leak colleagues' hours either: project_1 total = tech B's 2 h, not A's 4 h + B's 2 h.
select is(
  (select hours from public.hours_report((select d_from from r), (select d_to from r)) where kind = 'total_project' and project_id = tests.id('project_1')),
  2.00::numeric, 'tech B: project_1 total counts only tech B''s hours (tech A''s 4 h excluded)');
select is(
  (select sum(seconds) from public.hours_report((select d_from from r), (select d_to from r)) where kind = 'total_week'),
  (select sum(seconds) from public.hours_report((select d_from from r), (select d_to from r)) where kind = 'entry'),
  'tech B: weekly totals add up to tech B''s own entries only');
select is_empty(
  $$ select 1 from public.hours_report((select d_from from r), (select d_to from r), tests.id('tech_c'), tests.id('project_1'))
      where technician_id = tests.id('tech_c') or entry_id = tests.id('entry_c') $$,
  'tech B: cannot get tech C''s (ended) hours on the shared project');
reset role;

-- tech A asks for tech B: nothing of B's.
select tests.as_user('tech_a');
select is_empty(
  $$ select 1 from public.hours_report((select d_from from r), (select d_to from r), tests.id('tech_b'))
      where technician_id = tests.id('tech_b') or entry_id in (tests.id('entry_b'), '00000000-0000-4000-f000-0000000000b1') $$,
  'tech A: cannot get tech B''s hours');
reset role;

-- Admins without fresh MFA are treated like anyone else: forced to their own (empty) hours.
select tests.as_user('admin', 'aal1');
select is_empty($$ select 1 from public.hours_report((select d_from from r), (select d_to from r), tests.id('tech_a')) where kind <> 'total_week' $$,
  'admin aal1: hours_report for tech A returns nothing');
reset role;
select tests.as_user('admin', 'aal2', interval '13 hours');
select is_empty($$ select 1 from public.hours_report((select d_from from r), (select d_to from r), tests.id('tech_a')) where kind <> 'total_week' $$,
  'admin with stale TOTP: hours_report for tech A returns nothing');
reset role;
select tests.as_admin();
select ok(exists (select 1 from public.hours_report((select d_from from r), (select d_to from r), tests.id('tech_a')) where kind = 'entry'),
  'admin aal2: hours_report for tech A works');
reset role;

-- Inactive and expired sessions get an error, not data.
select tests.as_user('inactive');
select throws_ok($$ select * from public.hours_report(current_date - 7, current_date) $$, '42501', null, 'inactive: hours_report refused');
reset role;
select tests.as_user('tech_a', 'aal1', null, 's_tech_a_idle');
select throws_ok($$ select * from public.hours_report(current_date - 7, current_date) $$, '42501', null, 'idle session: hours_report refused');
reset role;
select tests.as_user('tech_a', 'aal1', null, 's_tech_a_old');
select throws_ok($$ select * from public.hours_report(current_date - 7, current_date) $$, '42501', null, '30-day-old session: hours_report refused');
reset role;

-- =====================================================================================================
-- 2. project_team: current members of the caller's own current projects; name and color only
-- =====================================================================================================
select is(
  (select pg_get_function_result('public.project_team(uuid)'::regprocedure)),
  'TABLE(id uuid, full_name text, calendar_color text)', 'project_team returns id, name and color only');

select tests.as_user('tech_a');
select throws_ok($$ select * from public.project_team(tests.id('project_2')) $$, '42501', null, 'tech A: cannot list project_2''s team');
reset role;
select tests.as_user('tech_b');
select results_eq($$ select id from public.project_team(tests.id('project_2')) $$, $$ values (tests.id('tech_b')) $$,
  'tech B: own project_2 team');
reset role;
select tests.as_user('tech_c');
select throws_ok($$ select * from public.project_team(tests.id('project_1')) $$, '42501', null, 'tech C (ended): cannot list the team');
reset role;
select tests.as_user('inactive');
select throws_ok($$ select * from public.project_team(tests.id('project_1')) $$, '42501', null, 'inactive (still assigned): cannot list the team');
reset role;
select tests.as_user('tech_a', 'aal1', null, 's_tech_a_idle');
select throws_ok($$ select * from public.project_team(tests.id('project_1')) $$, '42501', null, 'idle session: cannot list the team');
reset role;
select tests.as_user('admin', 'aal1');
select throws_ok($$ select * from public.project_team(tests.id('project_1')) $$, '42501', null, 'admin aal1: cannot list a team');
reset role;
select tests.as_user('tech_a');
select throws_ok($$ select * from public.project_team('00000000-0000-4000-d000-0000000000ff') $$, '42501', null, 'tech A: unknown project id refused');
select is_empty(
  $$ select 1 from public.project_team(tests.id('project_1')) where id in (tests.id('tech_c'), tests.id('inactive')) $$,
  'tech A: ended and inactive members are not listed');
reset role;

select * from finish();
rollback;
