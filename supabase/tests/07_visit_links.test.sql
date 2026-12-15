-- Review round 4 (0004_portal_visit_links.sql): a time entry's visit belongs to the same technician
-- and project, and a visit with linked entries keeps its technician and project.
begin;
select no_plan();

select tests.seed();

-- tech B also on project_1 (current), so there is a second valid assignment to move a visit to.
insert into public.project_members (project_id, technician_id) values (tests.id('project_1'), tests.id('tech_b'));

-- Visit V1: tech A, project_1, today, linked to a closed entry through check_in.
insert into public.visits (id, project_id, technician_id, starts_at, ends_at)
values ('00000000-0000-4000-e000-0000000000d1', tests.id('project_1'), tests.id('tech_a'), now(), now() + interval '2 hours');
select tests.as_user('tech_a');
select is((public.check_in(tests.id('project_1'))).visit_id, '00000000-0000-4000-e000-0000000000d1'::uuid, 'check_in links today''s visit of the same technician and project');
reset role;

-- Visit V2: tech A, project_1, next week, no entries yet.
insert into public.visits (id, project_id, technician_id, starts_at, ends_at)
values ('00000000-0000-4000-e000-0000000000d2', tests.id('project_1'), tests.id('tech_a'), now() + interval '7 days', now() + interval '7 days 2 hours');

select ok(exists (select 1 from pg_constraint where conname = 'time_entries_visit_fk'
                    and pg_get_constraintdef(oid) = 'FOREIGN KEY (visit_id, project_id, technician_id) REFERENCES visits(id, project_id, technician_id)'),
  'time_entries has the composite visit foreign key');
select ok(not exists (select 1 from pg_constraint where conname = 'time_entries_visit_id_fkey'), 'the single-column visit key is gone');

-- =====================================================================================================
-- Reassignment of a linked visit is refused
-- =====================================================================================================
select tests.as_admin();
select throws_ok(
  $$ update public.visits set technician_id = tests.id('tech_b') where id = '00000000-0000-4000-e000-0000000000d1' $$,
  '23503', 'this visit has time entries: cancel it and create a new visit instead of changing its technician or project',
  'admin cannot move a visit with time entries to another technician');
select throws_ok(
  $$ update public.visits set project_id = tests.id('project_2'), technician_id = tests.id('tech_b') where id = '00000000-0000-4000-e000-0000000000d1' $$,
  '23503', null, 'admin cannot move a visit with time entries to another project');
select lives_ok(
  $$ update public.visits set starts_at = starts_at + interval '30 minutes', ends_at = ends_at + interval '30 minutes' where id = '00000000-0000-4000-e000-0000000000d1' $$,
  'admin can still reschedule the time of a linked visit');
select lives_ok($$ update public.visits set status = 'cancelled' where id = '00000000-0000-4000-e000-0000000000d1' $$,
  'admin cancels the linked visit ...');
select lives_ok(
  $$ insert into public.visits (project_id, technician_id, starts_at, ends_at) values (tests.id('project_1'), tests.id('tech_b'), now() + interval '1 day', now() + interval '1 day 2 hours') $$,
  '... and creates a new one for the other technician');
-- A visit without time entries can still be moved.
select lives_ok($$ update public.visits set technician_id = tests.id('tech_b') where id = '00000000-0000-4000-e000-0000000000d2' $$,
  'a visit without time entries can move to another current assignment');
reset role;
select results_eq(
  $$ select v.technician_id, v.project_id from public.time_entries te join public.visits v on v.id = te.visit_id
      where te.technician_id = tests.id('tech_a') and te.visit_id is not null $$,
  $$ values (tests.id('tech_a'), tests.id('project_1')) $$,
  'tech A''s entry still points at a visit of tech A on project_1');

-- Even postgres (SQL Editor) is held by the foreign key once the trigger is out of the way.
alter table public.visits disable trigger visits_link_guard;
select throws_ok(
  $$ update public.visits set technician_id = tests.id('tech_b') where id = '00000000-0000-4000-e000-0000000000d1' $$,
  '23503', null, 'without the trigger, the composite foreign key still refuses the move');
alter table public.visits enable trigger visits_link_guard;

-- =====================================================================================================
-- An admin correction cannot link an entry to someone else's visit
-- =====================================================================================================
select tests.as_admin();
-- entry_b: tech B, project_2. visit_a_p1: tech A, project_1. visit_b_p2: tech B, project_2.
select throws_ok(
  $$ update public.time_entries set visit_id = tests.id('visit_a_p1'), edit_reason = 'link visit' where id = tests.id('entry_b') $$,
  '23503', null, 'admin correction linking an entry to another technician''s visit is refused');
select throws_ok(
  $$ insert into public.time_entries (project_id, technician_id, visit_id, check_in_at, check_out_at, edit_reason)
     values (tests.id('project_1'), tests.id('tech_b'), tests.id('visit_b_p2'), now() - interval '3 hours', now() - interval '1 hour', 'paper log') $$,
  '23503', null, 'admin correction linking an entry to a visit on another project is refused');
select lives_ok(
  $$ update public.time_entries set visit_id = tests.id('visit_b_p2'), edit_reason = 'link the right visit' where id = tests.id('entry_b') $$,
  'admin correction linking the entry to the technician''s own visit on the same project works');
select throws_ok(
  $$ update public.time_entries set project_id = tests.id('project_1'), edit_reason = 'wrong project' where id = tests.id('entry_b') $$,
  '23503', null, 'moving a linked entry to another project without its visit is refused');
select lives_ok(
  $$ update public.time_entries set project_id = tests.id('project_1'), visit_id = null, edit_reason = 'wrong project, unlinked' where id = tests.id('entry_b') $$,
  'moving an entry to another project works when it is unlinked from the old visit');
reset role;

select is(
  (select count(*) from public.time_entries te join public.visits v on v.id = te.visit_id
    where v.project_id <> te.project_id or v.technician_id <> te.technician_id),
  0::bigint, 'no time entry points at a visit of another technician or project');

select * from finish();
rollback;
