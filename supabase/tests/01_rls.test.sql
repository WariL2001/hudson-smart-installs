-- Row Level Security: what each caller can read and write (design/PORTAL_PLAN.md section 2).
begin;
select no_plan();

select tests.seed();

-- =====================================================================================================
-- Admin, aal2 with a fresh TOTP check: everything.
-- =====================================================================================================
select tests.as_admin();
select is(tests.n('profiles'), 5::bigint, 'admin aal2: all profiles');
select is(tests.n('clients'), 2::bigint, 'admin aal2: all clients');
select is(tests.n('client_admin_notes'), 1::bigint, 'admin aal2: client admin notes');
select is(tests.n('services'), 6::bigint, 'admin aal2: services');
select is(tests.n('projects'), 2::bigint, 'admin aal2: all projects');
select is(tests.n('project_admin_notes'), 1::bigint, 'admin aal2: project admin notes');
select is(tests.n('project_services'), 3::bigint, 'admin aal2: project services');
select is(tests.n('project_members'), 4::bigint, 'admin aal2: all assignments, current and ended');
select is(tests.n('visits'), 3::bigint, 'admin aal2: all visits');
select is(tests.n('project_notes'), 2::bigint, 'admin aal2: all notes');
select is(tests.n('time_entries'), 4::bigint, 'admin aal2: all time entries');
select cmp_ok(tests.n('audit_log'), '>', 0::bigint, 'admin aal2: audit log');
select lives_ok($$ insert into public.clients (name) values ('New client') $$, 'admin aal2: can create a client');
select lives_ok($$ update public.project_admin_notes set internal_notes = 'updated' where project_id = tests.id('project_1') $$, 'admin aal2: can edit admin notes');
select is((select internal_notes from public.project_admin_notes where project_id = tests.id('project_1')), 'updated', 'admin aal2: admin note saved');
select lives_ok($$ update public.visits set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id = tests.id('visit_a_p1') $$, 'admin aal2: can reschedule a visit');
select throws_ok($$ delete from public.project_members where technician_id = tests.id('tech_a') $$, '42501', null, 'admin aal2: assignments are never deleted (no delete privilege)');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'admin aal2: audit log cannot be deleted');
select throws_ok($$ insert into public.audit_log (table_name, row_id, action) values ('x', 'y', 'insert') $$, '42501', null, 'admin aal2: audit log cannot be written directly');
reset role;

-- =====================================================================================================
-- Admin with a stale TOTP check (13 h) and admin at aal1: nothing admin-only.
-- =====================================================================================================
select tests.as_user('admin', 'aal2', interval '13 hours');
select is(tests.n('client_admin_notes'), 0::bigint, 'admin stale TOTP: no client admin notes');
select is(tests.n('project_admin_notes'), 0::bigint, 'admin stale TOTP: no project admin notes');
select is(tests.n('audit_log'), 0::bigint, 'admin stale TOTP: no audit log');
select is(tests.n('profiles'), 1::bigint, 'admin stale TOTP: own profile only');
select is(tests.n('clients'), 0::bigint, 'admin stale TOTP: no clients');
select is(tests.n('projects'), 0::bigint, 'admin stale TOTP: no projects');
select is(tests.n('visits'), 0::bigint, 'admin stale TOTP: no visits');
select is(tests.n('time_entries'), 0::bigint, 'admin stale TOTP: no time entries');
select is(tests.n('project_members'), 0::bigint, 'admin stale TOTP: no assignments');
select is(tests.n('project_notes'), 0::bigint, 'admin stale TOTP: no notes');
reset role;

select tests.as_user('admin', 'aal1', null);
select is(tests.n('client_admin_notes'), 0::bigint, 'admin aal1: no client admin notes');
select is(tests.n('project_admin_notes'), 0::bigint, 'admin aal1: no project admin notes');
select is(tests.n('audit_log'), 0::bigint, 'admin aal1: no audit log');
select is(tests.n('profiles'), 1::bigint, 'admin aal1: own profile only');
select is(tests.n('clients'), 0::bigint, 'admin aal1: no clients');
select is(tests.n('projects'), 0::bigint, 'admin aal1: no projects');
select is(tests.n('visits'), 0::bigint, 'admin aal1: no visits');
select is(tests.n('time_entries'), 0::bigint, 'admin aal1: no time entries');
select is(tests.n('project_members'), 0::bigint, 'admin aal1: no assignments');
select is(tests.n('project_notes'), 0::bigint, 'admin aal1: no notes');
select is_empty($$ update public.clients set name = 'hacked' returning id $$, 'admin aal1: cannot edit clients');
select throws_ok($$ insert into public.project_admin_notes (project_id, internal_notes) values (tests.id('project_2'), 'x') $$, '42501', null, 'admin aal1: cannot write admin notes');
select is_empty($$ update public.profiles set role = 'technician' where id = tests.id('tech_a') returning id $$, 'admin aal1: cannot change another user''s role');
select throws_ok($$ update public.profiles set role = 'technician' where id = tests.id('admin') $$, '42501', null, 'admin aal1: the trigger blocks a role change even on the own row');
reset role;

-- aal2 but no TOTP entry in amr at all.
select tests.as_user('admin', 'aal2', null);
select is(tests.n('project_admin_notes'), 0::bigint, 'admin aal2 without a TOTP amr entry: no admin data');
reset role;

-- =====================================================================================================
-- Technician A: current assignment on project_1.
-- =====================================================================================================
select tests.as_user('tech_a');
select is(tests.n('profiles'), 1::bigint, 'tech A: own profile only');
select results_eq($$ select id from public.profiles $$, $$ values (tests.id('tech_a')) $$, 'tech A: the visible profile is their own');
select is(tests.n('clients'), 1::bigint, 'tech A: only the client of the assigned project');
select results_eq($$ select id from public.clients $$, $$ values (tests.id('client_1')) $$, 'tech A: client_1 only');
select is(tests.n('client_admin_notes'), 0::bigint, 'tech A: no client admin notes');
select is(tests.n('services'), 6::bigint, 'tech A: services list');
select results_eq($$ select id from public.projects $$, $$ values (tests.id('project_1')) $$, 'tech A: project_1 only');
select is(tests.n('project_admin_notes'), 0::bigint, 'tech A: no project admin notes');
select is(tests.n('project_services'), 2::bigint, 'tech A: services of project_1 only');
select results_eq($$ select project_id, technician_id from public.project_members $$, $$ values (tests.id('project_1'), tests.id('tech_a')) $$, 'tech A: own assignment only');
select results_eq($$ select id from public.visits $$, $$ values (tests.id('visit_a_p1')) $$, 'tech A: own visit only (not tech C''s on the same project)');
select results_eq($$ select body from public.project_notes $$, $$ values ('A: conduit run done') $$, 'tech A: notes of project_1 only');
select results_eq($$ select id from public.time_entries $$, $$ values (tests.id('entry_a')) $$, 'tech A: own time entries only');
select is(tests.n('audit_log'), 0::bigint, 'tech A: no audit log');
-- Never B's data, by id.
select is_empty($$ select 1 from public.projects where id = tests.id('project_2') $$, 'tech A: cannot read project_2 by id');
select is_empty($$ select 1 from public.visits where technician_id = tests.id('tech_b') $$, 'tech A: cannot read tech B''s visits');
select is_empty($$ select 1 from public.time_entries where technician_id = tests.id('tech_b') $$, 'tech A: cannot read tech B''s hours');
select is_empty($$ select 1 from public.project_notes where project_id = tests.id('project_2') $$, 'tech A: cannot read tech B''s notes');
select is_empty($$ select 1 from public.profiles where id = tests.id('tech_b') $$, 'tech A: cannot read a colleague''s profile');
select is_empty($$ select 1 from public.clients where id = tests.id('client_2') $$, 'tech A: cannot read client_2 contacts');
-- Writes.
select throws_ok($$ insert into public.projects (client_id, title, address_line1) values (tests.id('client_1'), 'x', 'y') $$, '42501', null, 'tech A: cannot create projects');
select is_empty($$ update public.projects set title = 'changed' where id = tests.id('project_1') returning id $$, 'tech A: cannot update projects directly');
select is_empty($$ delete from public.projects where id = tests.id('project_1') returning id $$, 'tech A: cannot delete projects');
select throws_ok($$ insert into public.clients (name) values ('x') $$, '42501', null, 'tech A: cannot create clients');
select is_empty($$ update public.clients set phone = '000' returning id $$, 'tech A: cannot edit client contacts');
select throws_ok($$ insert into public.visits (project_id, technician_id, starts_at, ends_at) values (tests.id('project_1'), tests.id('tech_a'), now(), now() + interval '1 hour') $$, '42501', null, 'tech A: cannot create visits');
select is_empty($$ update public.visits set starts_at = starts_at - interval '1 day' returning id $$, 'tech A: cannot reschedule visits');
select throws_ok($$ insert into public.time_entries (project_id, technician_id, check_in_at) values (tests.id('project_1'), tests.id('tech_a'), now() - interval '9 hours') $$, '23514', null, 'tech A: direct insert without a reason is stopped by the guard');
select throws_ok($$ insert into public.time_entries (project_id, technician_id, check_in_at, check_out_at, edit_reason) values (tests.id('project_1'), tests.id('tech_a'), now() - interval '9 hours', now() - interval '8 hours', 'x') $$, '42501', null, 'tech A: direct insert of a closed entry with a reason is refused by RLS');
select is_empty($$ update public.time_entries set check_in_at = check_in_at - interval '3 hours' returning id $$, 'tech A: cannot edit own times');
select throws_ok($$ delete from public.time_entries $$, '42501', null, 'tech A: cannot delete time entries (no delete privilege)');
select lives_ok($$ insert into public.project_notes (project_id, author_id, body) values (tests.id('project_1'), tests.id('tech_a'), 'A: second note') $$, 'tech A: can add a note on the assigned project');
select throws_ok($$ insert into public.project_notes (project_id, author_id, body) values (tests.id('project_2'), tests.id('tech_a'), 'x') $$, '42501', null, 'tech A: cannot add a note on another project');
select throws_ok($$ insert into public.project_notes (project_id, author_id, body) values (tests.id('project_1'), tests.id('tech_b'), 'x') $$, '42501', null, 'tech A: cannot write a note as someone else');
select is_empty($$ update public.project_notes set body = 'edited' returning id $$, 'tech A: notes are append-only (no update)');
select is_empty($$ delete from public.project_notes returning id $$, 'tech A: notes are append-only (no delete)');
select throws_ok($$ insert into public.project_admin_notes (project_id, internal_notes) values (tests.id('project_1'), 'x') $$, '42501', null, 'tech A: cannot write admin notes');
select throws_ok($$ insert into public.project_members (project_id, technician_id) values (tests.id('project_2'), tests.id('tech_a')) $$, '42501', null, 'tech A: cannot assign themselves');
select is_empty($$ update public.project_members set ended_at = null returning project_id $$, 'tech A: cannot change assignments');
select lives_ok($$ update public.profiles set phone = '555-9999', calendar_color = '#22AA88' where id = tests.id('tech_a') $$, 'tech A: can edit own phone and color');
select throws_ok($$ update public.profiles set role = 'admin' where id = tests.id('tech_a') $$, '42501', null, 'tech A: cannot make themselves admin');
select throws_ok($$ update public.profiles set active = false where id = tests.id('tech_a') $$, '42501', null, 'tech A: cannot change active');
select throws_ok($$ update public.profiles set email = 'x@example.test' where id = tests.id('tech_a') $$, '42501', null, 'tech A: cannot change email');
select is_empty($$ update public.profiles set full_name = 'x' where id = tests.id('tech_b') returning id $$, 'tech A: cannot edit a colleague''s profile');
select is_empty($$ update public.services set label = 'x' returning slug $$, 'tech A: cannot edit services');
reset role;

-- =====================================================================================================
-- Technician B: current assignment on project_2 only. Never sees A's data.
-- =====================================================================================================
select tests.as_user('tech_b');
select results_eq($$ select id from public.projects $$, $$ values (tests.id('project_2')) $$, 'tech B: project_2 only');
select results_eq($$ select id from public.clients $$, $$ values (tests.id('client_2')) $$, 'tech B: client_2 only');
select results_eq($$ select id from public.visits $$, $$ values (tests.id('visit_b_p2')) $$, 'tech B: own visit only');
select results_eq($$ select id from public.time_entries $$, $$ values (tests.id('entry_b')) $$, 'tech B: own hours only');
select results_eq($$ select body from public.project_notes $$, $$ values ('B: patch panel labelled') $$, 'tech B: own project''s notes only');
select is_empty($$ select 1 from public.projects where id = tests.id('project_1') $$, 'tech B: cannot read A''s project');
select is_empty($$ select 1 from public.visits where technician_id = tests.id('tech_a') $$, 'tech B: cannot read A''s visits');
select is_empty($$ select 1 from public.time_entries where technician_id = tests.id('tech_a') $$, 'tech B: cannot read A''s hours');
select is_empty($$ select 1 from public.project_notes where project_id = tests.id('project_1') $$, 'tech B: cannot read A''s notes');
select is_empty($$ select 1 from public.project_services where project_id = tests.id('project_1') $$, 'tech B: cannot read A''s project services');
select is_empty($$ select 1 from public.project_members where technician_id = tests.id('tech_a') $$, 'tech B: cannot read A''s assignment');
select is(tests.n('client_admin_notes'), 0::bigint, 'tech B: no client admin notes');
select is(tests.n('project_admin_notes'), 0::bigint, 'tech B: no project admin notes');
reset role;

-- =====================================================================================================
-- Technician C: assignment on project_1 ended. Keeps own hours, loses project, client and visits.
-- =====================================================================================================
select tests.as_user('tech_c');
select is(tests.n('projects'), 0::bigint, 'tech C (ended): no projects');
select is(tests.n('clients'), 0::bigint, 'tech C (ended): no client contacts');
select is(tests.n('visits'), 0::bigint, 'tech C (ended): no visits, past ones included');
select is(tests.n('project_notes'), 0::bigint, 'tech C (ended): no notes');
select is(tests.n('project_services'), 0::bigint, 'tech C (ended): no project services');
select results_eq($$ select id from public.time_entries $$, $$ values (tests.id('entry_c')) $$, 'tech C (ended): still sees own time entries');
select results_eq($$ select project_id from public.project_members where ended_at is not null $$, $$ values (tests.id('project_1')) $$, 'tech C (ended): sees own ended assignment row');
select throws_ok($$ insert into public.project_notes (project_id, author_id, body) values (tests.id('project_1'), tests.id('tech_c'), 'x') $$, '42501', null, 'tech C (ended): cannot add notes');
reset role;

-- =====================================================================================================
-- Inactive technician (still assigned): nothing at all.
-- =====================================================================================================
select tests.as_user('inactive');
select is(tests.n('profiles'), 0::bigint, 'inactive: no profile');
select is(tests.n('clients'), 0::bigint, 'inactive: no clients');
select is(tests.n('services'), 0::bigint, 'inactive: no services');
select is(tests.n('projects'), 0::bigint, 'inactive: no projects');
select is(tests.n('project_services'), 0::bigint, 'inactive: no project services');
select is(tests.n('project_members'), 0::bigint, 'inactive: no assignments');
select is(tests.n('visits'), 0::bigint, 'inactive: no visits');
select is(tests.n('project_notes'), 0::bigint, 'inactive: no notes');
select is(tests.n('time_entries'), 0::bigint, 'inactive: no time entries');
select throws_ok($$ insert into public.project_notes (project_id, author_id, body) values (tests.id('project_1'), tests.id('inactive'), 'x') $$, '42501', null, 'inactive: cannot add notes');
select is_empty($$ update public.profiles set active = true where id = tests.id('inactive') returning id $$, 'inactive: cannot reactivate themselves (own row not even visible)');
reset role;

-- =====================================================================================================
-- Session limits (Free plan, enforced in the database): tech A with an old or idle session.
-- =====================================================================================================
select tests.as_user('tech_a', 'aal1', null, 's_tech_a_old');
select is(tests.n('projects'), 0::bigint, 'session older than 30 days: no projects');
select is(tests.n('time_entries'), 0::bigint, 'session older than 30 days: no time entries');
select is(tests.n('profiles'), 0::bigint, 'session older than 30 days: no profile');
reset role;
select tests.as_user('tech_a', 'aal1', null, 's_tech_a_idle');
select is(tests.n('projects'), 0::bigint, 'session idle for 8 days: no projects');
select is(tests.n('time_entries'), 0::bigint, 'session idle for 8 days: no time entries');
reset role;
-- A session_id that is not in auth.sessions (signed out).
select tests.as_user('tech_a', 'aal1', null, 'project_1');
select is(tests.n('projects'), 0::bigint, 'signed-out session: no projects');
reset role;
-- An admin whose session is too old gets nothing either, even with fresh TOTP.
update auth.sessions set created_at = now() - interval '31 days' where id = tests.id('s_admin');
select tests.as_admin();
select is(tests.n('project_admin_notes'), 0::bigint, 'admin with a 31-day-old session: no admin data');
reset role;
update auth.sessions set created_at = now() - interval '1 day' where id = tests.id('s_admin');

-- =====================================================================================================
-- anon: no privilege on any portal table.
-- =====================================================================================================
select tests.as_anon();
select throws_ok($$ select count(*) from public.profiles $$, '42501', null, 'anon: profiles denied');
select throws_ok($$ select count(*) from public.clients $$, '42501', null, 'anon: clients denied');
select throws_ok($$ select count(*) from public.client_admin_notes $$, '42501', null, 'anon: client admin notes denied');
select throws_ok($$ select count(*) from public.services $$, '42501', null, 'anon: services denied');
select throws_ok($$ select count(*) from public.projects $$, '42501', null, 'anon: projects denied');
select throws_ok($$ select count(*) from public.project_admin_notes $$, '42501', null, 'anon: project admin notes denied');
select throws_ok($$ select count(*) from public.project_services $$, '42501', null, 'anon: project services denied');
select throws_ok($$ select count(*) from public.project_members $$, '42501', null, 'anon: assignments denied');
select throws_ok($$ select count(*) from public.visits $$, '42501', null, 'anon: visits denied');
select throws_ok($$ select count(*) from public.project_notes $$, '42501', null, 'anon: notes denied');
select throws_ok($$ select count(*) from public.time_entries $$, '42501', null, 'anon: time entries denied');
select throws_ok($$ select count(*) from public.audit_log $$, '42501', null, 'anon: audit log denied');
select throws_ok($$ insert into public.clients (name) values ('x') $$, '42501', null, 'anon: cannot write');
select throws_ok($$ select public.check_in(tests.id('project_1')) $$, '42501', null, 'anon: check_in denied');
select throws_ok($$ select public.check_out(tests.id('entry_a')) $$, '42501', null, 'anon: check_out denied');
select throws_ok($$ select * from public.hours_report(current_date - 7, current_date) $$, '42501', null, 'anon: hours_report denied');
select throws_ok($$ select * from public.project_team(tests.id('project_1')) $$, '42501', null, 'anon: project_team denied');
select throws_ok($$ select public.set_project_status(tests.id('project_1'), 'completed') $$, '42501', null, 'anon: set_project_status denied');
select throws_ok($$ select private.is_admin() $$, '42501', null, 'anon: private helpers denied');
reset role;

-- =====================================================================================================
-- Structure: RLS on everywhere, nothing granted to anon, functions locked down.
-- =====================================================================================================
select is(
  (select count(*) from pg_tables where schemaname = 'public'
     and tablename in ('profiles','clients','client_admin_notes','services','projects','project_admin_notes',
                       'project_services','project_members','visits','project_notes','time_entries','audit_log')
     and rowsecurity),
  12::bigint, 'RLS is enabled on all 12 portal tables');
select is(
  (select count(*) from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'
     and table_name in ('profiles','clients','client_admin_notes','services','projects','project_admin_notes',
                        'project_services','project_members','visits','project_notes','time_entries','audit_log')),
  0::bigint, 'no table privilege is granted to anon');
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and p.prosecdef
       and not coalesce(p.proconfig @> array['search_path=""'], false)),
  0::bigint, 'every security definer function pins an empty search_path');
select ok(not has_function_privilege('anon', 'public.check_in(uuid, numeric, numeric, numeric)', 'execute'), 'anon cannot execute check_in');
select ok(not has_function_privilege('authenticated', 'private.bootstrap_admin(text)', 'execute'), 'authenticated cannot execute bootstrap_admin');
select ok(not has_function_privilege('service_role', 'private.bootstrap_admin(text)', 'execute'), 'service_role cannot execute bootstrap_admin');
select ok(not has_function_privilege('authenticated', 'private.purge_old_locations()', 'execute'), 'authenticated cannot run the purge');
select ok(not has_function_privilege('anon', 'private.is_member(uuid)', 'execute'), 'anon cannot execute private helpers');
select ok(not has_schema_privilege('anon', 'private', 'usage'), 'anon has no usage on the private schema');

select * from finish();
rollback;
