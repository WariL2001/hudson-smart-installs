# Operations portal plan (`/portal`)

## Where we left off (2026-12-15)

**Step 4 (auth) is done and pushed on branch `portal-4-auth`. Not merged.**

- Preview: https://hudson-smart-installs-9a44-m4sni22p1-waril2001s-projects.vercel.app (Vercel SSO-protected).
- Verified locally against the local Supabase stack: 46/46 end-to-end checks covering magic link,
  password, invite → set password, reset password, sign out, signed-out redirects and generic messages.
  pgTAP 362/362, the Auth smoke test and lint also pass. Public pages ship no Supabase code. Turbopack
  regrouped the same modules into one more file, so First Load JS is +0.2 KB gzip on each public page.
- **The preview answers 503 "Portal not configured" on /portal** (it answered 500 before that fallback was
  added). Pending: in Vercel, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  (staging values) for **Preview**, then **redeploy**. Both are inlined at build time, so a redeploy is required.
  Production needs its own values before /portal works there. Until then it shows the same 503 page,
  never a crash.
- **Staging dashboard tasks (owner):**
  - Auth → URL Configuration → Redirect URLs, add 4 entries: `http://localhost:3000/portal`,
    `http://localhost:3000/portal/**`, `https://*-waril2001s-projects.vercel.app/portal`,
    `https://*-waril2001s-projects.vercel.app/portal/**`. Site URL: `http://localhost:3000/portal`.
  - Auth → Email provider: minimum password length **12**.
  - Auth → Email Templates: Magic Link, Invite user, Reset Password. Paste the text of
    `supabase/templates/magic_link.html`, `invite.html` and `recovery.html`. Subjects: "Your HSI Portal
    sign-in link", "You're invited to the HSI Portal", "Reset your HSI Portal password".
- **Next action:** `/codex:adversarial-review --base main` on `portal-4-auth`, fix per the triage rule,
  then merge (`--no-ff`) when the owner says so. After that, step 5 (MFA for admins).

---

Rules: `AGENTS.md`. Branch for this plan: `portal-plan`. No code in this branch, only this document.

An internal tool for Hudson Smart Installs staff: projects, schedule, check-in/check-out and hours.
It lives at `/portal` in this Next.js app, but it must behave like a separate app. It is private,
`noindex`, never linked from the public site, and it does not change a single byte that public pages ship.

Stack: Supabase (Auth + Postgres with Row Level Security), `@supabase/ssr` + `@supabase/supabase-js`,
Next.js 16 App Router, Tailwind 4, `zod` (already installed). Mobile-first, installable as a PWA.

Time zone: every timestamp is stored as `timestamptz` (UTC). The UI and reports use
`America/New_York`. Weeks start on Monday.

---

## 1. Data model

All tables live in the `public` schema (exposed through the Supabase Data API) with RLS **on** and
**no grants to `anon`**. Helper functions live in a `private` schema, which the Data API does not expose.

### Enums
| Enum | Values |
|---|---|
| `app_role` | `admin`, `technician` |
| `project_status` | `lead`, `scheduled`, `in_progress`, `on_hold`, `completed`, `cancelled` |
| `visit_status` | `scheduled`, `done`, `cancelled` |

### Tables

**`profiles`**: one row per staff member, 1:1 with `auth.users`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | FK → `auth.users.id` on delete cascade |
| `full_name` | text not null | |
| `email` | text not null | copied from `auth.users` by trigger, read-only |
| `phone` | text | |
| `role` | `app_role` not null default `technician` | only an admin (or the bootstrap function) can change it (trigger) |
| `active` | boolean not null default true | false = no access at all, history kept |
| `calendar_color` | text | hex color for the calendar |
| `created_at`, `updated_at` | timestamptz | |

A trigger on `auth.users` insert creates the profile as `technician`. Nobody signs up by
themselves: users exist only by invitation (section 4).

**`clients`**
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name` | text not null | person or business |
| `phone`, `email` | text | technicians see these only for clients of their current assignments |
| `created_by` | uuid → profiles | |
| `created_at`, `updated_at` | timestamptz | |

**`client_admin_notes`**: admin-only, 1:1 with `clients`
| `client_id` uuid PK → clients (cascade), `notes` text, `updated_by`, `updated_at` |
|---|

Admin-only fields live in their own tables, never as columns next to data that technicians can read.
Both roles use the same Postgres role (`authenticated`), so column-level grants cannot tell an admin
from a technician. RLS can, but it works on whole rows. (Review round 1.)

**`services`**: lookup list, seeded from the site's service categories
| Column | Type | Notes |
|---|---|---|
| `slug` | text PK | e.g. `security-cameras`, `data-cabling`, `tv-mounting` |
| `label` | text not null | |
| `active` | boolean default true | |
| `sort` | int | |

**`projects`**
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `client_id` | uuid → clients not null | |
| `title` | text not null | e.g. "4 cameras + NVR, rear lot" |
| `address_line1` | text not null | |
| `address_line2`, `city`, `state` (default `NJ`), `zip` | text | |
| `status` | `project_status` not null default `lead` | |
| `scope` | text | job description visible to the assigned technicians |
| `created_by` | uuid → profiles | |
| `created_at`, `updated_at` | timestamptz | |

**`project_admin_notes`**: admin-only, 1:1 with `projects`
| `project_id` uuid PK → projects (cascade), `internal_notes` text (pricing, client issues), `updated_by`, `updated_at` |
|---|

**`project_services`**: many-to-many
| `project_id` → projects (cascade), `service_slug` → services | PK (`project_id`, `service_slug`) |
|---|---|

**`project_members`**: the assignment. A technician sees a project only through a **current** row
in this table. Rows are never deleted, so history keeps its foreign keys.
| Column | Type | Notes |
|---|---|---|
| `project_id` | uuid → projects (restrict) | |
| `technician_id` | uuid → profiles | |
| `assigned_at`, `assigned_by` | | |
| `ended_at`, `ended_by` | timestamptz / uuid, nullable | null = current. Ending an assignment removes access at once |
| PK | (`project_id`, `technician_id`) | reassigning sets `ended_at` back to null |

Ending an assignment (an admin action):
- It is refused while the technician has an open time entry on that project. The admin first closes
  that entry, with a reason.
- It cancels that technician's future `scheduled` visits on the project.
- Past visits and time entries stay, and the technician keeps seeing their own hours (section 2,
  `hours_report`).

**`visits`**: calendar entries (one project can have several visits and several technicians)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `project_id`, `technician_id` | uuid | **composite FK → `project_members`**, so a visit can only go to an assigned technician |
| `starts_at`, `ends_at` | timestamptz not null | check `ends_at > starts_at` |
| `status` | `visit_status` default `scheduled` | |
| `notes` | text | e.g. "bring the 24U rack" |
| `created_by`, `updated_by`, `created_at`, `updated_at` | | |

Index: (`technician_id`, `starts_at`) for the calendar.

**`project_notes`**: field log, written by the admin or the assigned technicians
| `id`, `project_id` → projects, `author_id` → profiles, `body` text not null, `created_at` |
|---|

Notes are append-only (no update or delete for technicians), so the log stays trustworthy.

**`time_entries`**: check-in/check-out
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `project_id`, `technician_id` | uuid | composite FK → `project_members` |
| `visit_id` | uuid, nullable | linked when the check-in matches a visit of that day. **Composite FK `(visit_id, project_id, technician_id)` → `visits`**, so an entry can only point at a visit of the same technician and project (review round 4). A visit with linked entries cannot change technician or project: the admin cancels it and creates a new visit |
| `check_in_at` | timestamptz not null | **set by the server (`now()`)**, never by the client |
| `check_out_at` | timestamptz null | null = still checked in. Check `check_out_at > check_in_at` |
| `check_in_lat`, `check_in_lng`, `check_in_accuracy_m` | numeric, nullable | only if the user allowed location at that moment |
| `check_out_lat`, `check_out_lng`, `check_out_accuracy_m` | numeric, nullable | same |
| `edited_by`, `edited_at`, `edit_reason` | | filled when an admin corrects an entry; `edit_reason` is required for any edit |
| `created_at` | timestamptz | |

Partial unique index: one open entry per technician
(`unique (technician_id) where check_out_at is null`).

**`audit_log`**: insert-only, written by triggers on `profiles`, `projects`, `visits`, `time_entries`
| `id` bigint identity, `actor_id`, `table_name`, `row_id`, `action` (insert/update/delete), `old` jsonb, `new` jsonb, `at` timestamptz |
|---|

**Location never enters the audit log.** The audit trigger removes `check_in_lat`, `check_in_lng`,
`check_in_accuracy_m`, `check_out_lat`, `check_out_lng` and `check_out_accuracy_m` from both `old`
and `new` before it inserts. It records only `location_changed: true`. The 90-day purge therefore
leaves no copy behind, and the purge itself writes no coordinates. (Review round 1.)

### Location retention (owner decision)
Stored locations are kept **90 days**. A nightly `pg_cron` job (available on the Free plan) sets the
six location columns to null on entries whose `check_in_at` is older than 90 days. Times stay.

### Derived data
- **`hours_report(from_date, to_date, technician_id?, project_id?)`**: a `security definer` function.
  For an admin it returns any technician. For anyone else it forces `technician_id = auth.uid()`
  and returns only the project title, not the scope, client or notes. So a technician still sees
  their own hours after an assignment ends, without regaining access to that project. It returns one
  row per closed entry plus totals per technician, project and ISO week, computed in
  `America/New_York`. An entry is counted on its check-in day. Open entries are listed apart,
  flagged "not checked out", and are not summed.
  Every row carries `seconds` (exact elapsed time) and `hours` (`round(seconds / 3600, 2)`, computed
  once from that row's own seconds). Totals sum raw seconds, never rounded entry hours: six
  10-minute entries total exactly 1.00 h, not 1.02 h. The UI shows the totals the function returns
  and never adds up the `hours` column itself. (Review round 2.)
- **Phase 1 counts raw check-in to check-out time.** No breaks, overtime or rounding (owner decision).
  See "Later" (section 10).
- Entries open for more than 12 hours show a "forgot to check out?" warning to the technician and
  the admin. No automatic close-out: an admin fixes them with a reason.

### Relations at a glance
```
auth.users 1─1 profiles
clients 1─0..1 client_admin_notes
projects 1─0..1 project_admin_notes
clients 1─* projects *─* services            (project_services)
projects 1─* project_members *─1 profiles    (assignment)
project_members 1─* visits                   (calendar)
project_members 1─* time_entries *─0..1 visits
projects 1─* project_notes
```

---

## 2. Row Level Security

### Helper functions (`private` schema, `security definer`, `stable`, `search_path = ''`)
- `private.session_ok()`: the JWT's `session_id` still exists in `auth.sessions`; that session was
  created less than **30 days** ago, and it was last refreshed less than **7 days** ago. This applies
  the 30-day limit on the Free plan **in the database**, so a direct Data API call with an old token
  fails too, not only the portal pages. The 7-day check is **not a guarantee** on Free: it only stops
  a token that was not refreshed. A client back after 8 idle days can refresh first (Free has no Auth
  inactivity timeout), which moves `refreshed_at`, and is then let in again. See "Sessions"
  (section 4). Column names checked against the live `auth.sessions` schema in step 3.
- `private.is_active()`: `session_ok()` and the caller has a profile with `active = true`.
- `private.is_admin()`: `is_active()`, `role = 'admin'`, `auth.jwt()->>'aal' = 'aal2'`, **and** a
  `totp` entry in the JWT's `amr` claim with a timestamp less than **12 hours** old.
  The MFA step-up is therefore enforced by the database, not only by the proxy. An admin whose MFA
  check is stale gets no admin data through any client, and in practice no data at all, since admins
  are not project members. (Review round 1.)
- `private.is_member(project_id)`: `is_active()` and a **current** row (`ended_at is null`) in
  `project_members` for the caller and that project.

All functions in `private` and every RPC below: `revoke execute ... from public, anon`, then
`grant execute ... to authenticated` only where a client needs to call it. Postgres grants
`execute` to `PUBLIC` by default, so the revoke is required.

Policies call them as `(select private.is_admin())` so Postgres evaluates them once per query, not
once per row.

### Policies per table
Nothing is granted to `anon`. Every policy below targets the `authenticated` role.

| Table | Admin (aal2) | Technician (active) |
|---|---|---|
| `profiles` | all | select **own row only**; update own row (a trigger blocks changes to `role`, `active` and `email` unless `is_admin()` or the bootstrap function). Colleagues' names and colors come from the `project_team(project_id)` RPC (security definer: requires `is_member(project_id)` and returns only `id`, `full_name` and `calendar_color` of the current members). No colleague phone or email |
| `clients` | all | select where the client has a project with `is_member(project.id)`. The row holds name, phone and email only (owner decision: contacts on assigned projects only) |
| `client_admin_notes` | all | **none** |
| `services` | all | select |
| `projects` | all | select where `is_member(id)`. **No insert, update or delete.** Status changes go through the `set_project_status` RPC below |
| `project_admin_notes` | all | **none** |
| `project_services` | all | select where `is_member(project_id)` |
| `project_members` | all | select own rows (`technician_id = auth.uid()`), current and ended |
| `visits` | select, insert, update (only admins reschedule in phase 1, owner decision). **Never deleted**: a visit leaves the calendar with `status = 'cancelled'`; a `before delete` trigger refuses deletes for every role (review round 3) | select where `technician_id = auth.uid()` and `is_member(project_id)`. No insert, update or delete |
| `project_notes` | all | select where `is_member(project_id)`; insert where `is_member(project_id)` and `author_id = auth.uid()`. No update/delete |
| `time_entries` | select, insert, update (corrections require `edit_reason`, logged in `audit_log`, and must leave the entry **closed**: only `check_in` opens entries, review round 3). **No direct delete**: `void_time_entry` below | select where `technician_id = auth.uid()` and `is_active()`. **No direct insert/update/delete**: only through the functions below |
| `audit_log` | select | none |

### Technician RPCs (`security definer`, called through `supabase.rpc`, execute granted to `authenticated` only)
- `check_in(project_id, lat?, lng?, accuracy_m?)`: requires `is_member(project_id)`, inserts with
  `technician_id = auth.uid()` and `check_in_at = now()`, links today's visit if there is one, and
  fails if the caller already has an open entry. It locks the current `project_members` row
  (`for update`) until it commits, and scheduling a visit locks it `for share`. Ending an assignment
  updates that row, so it waits for an in-flight check-in (then refuses: open entry) or new visit (then
  cancels it), and a check-in or visit that arrives while an assignment is being ended waits, then
  fails. (Review round 2.)
- `check_out(entry_id, lat?, lng?, accuracy_m?)`: **requires `is_active()`** and the id of the entry
  to close. It closes that entry with `now()` only if it is the caller's and still open. If it is
  already closed (a retry whose first response was lost, or an admin closed it), it returns the entry
  unchanged: a delayed retry never touches the next shift and never overwrites the first checkout's
  time or location. An unknown id and another technician's entry both fail with "no such time entry".
  A deactivated technician, or one whose session is past its limits, cannot change their hours. Their
  open entry stays open, shows up in the admin's alerts, and the admin closes it with a reason.
  (Review rounds 1 and 3.)
- `set_project_status(project_id, status)`: requires `is_member(project_id)` and allows only
  `in_progress` or `completed` (owner decision). It changes nothing else, and the change is audited.

Technicians cannot pick or edit times, and cannot touch anyone else's entries.

### Admin corrections (review round 3)
Admins correct time entries with a direct insert or update and an `edit_reason`, and the result must
be **closed** (`check_out_at` set). Admins can close an open entry, but they can never insert an open
entry, reopen a closed one, or edit an open one and leave it open. Open entries exist only through
`check_in`, which holds the assignment lock, so no correction can leave an open entry on an ended
assignment, before, during or after the termination.

### Admin RPC
- `void_time_entry(entry_id, reason)`: requires `is_admin()` and a non-blank reason. It deletes the
  entry and `audit_log` keeps the old row (without locations), the admin as actor and
  `new = {"void_reason": ...}`. Nobody can delete a time entry directly: `authenticated` has no delete
  privilege, and a `before delete` trigger refuses any delete without the reason, for `service_role`
  and the SQL Editor too. (Review round 2.)

### Why two read functions are security definer (decided in step 3)
`hours_report` and `project_team` only read, yet they are `security definer`, not invoker. An early
draft had `hours_report` as invoker; review round 1 changed it, and step 3 confirmed why. Run as
invoker, RLS breaks both:
- `hours_report` joins `projects` for the title. Once an assignment ends, RLS hides that project,
  so the technician's own entries disappear. That breaks the rule above: a technician keeps their own
  hours after an assignment ends.
- `project_team` reads colleagues' `profiles` rows. RLS shows a technician only their own row, so the
  team would list only the caller. Opening colleague rows would expose phone and email.

The alternatives reopen exactly what review round 1 closed: a policy that lets technicians read
projects they once logged time on, or colleague profile rows. So both stay definer and do their own
checks. `hours_report` forces `technician_id = auth.uid()` unless `is_admin()` (totals included), and
refuses callers that fail `is_active()`. `project_team` requires `is_member(project_id)` or
`is_admin()` and returns only `id`, `full_name` and `calendar_color` of current, active members.
`supabase/tests/03_definer_reads.test.sql` proves both halves: it fails if either function becomes
invoker, and it shows no technician gets another technician's hours, totals or team through any
argument.

Security Advisor on staging (step 3) warns "authenticated_security_definer_function_executable" for
all six public RPCs. Accepted as intentional (owner decision): `check_in`, `check_out` and
`set_project_status` are the controlled write paths, `hours_report` and `project_team` stay definer
for the reason above, and `void_time_entry` is the admin-only controlled delete, checked by
`is_admin()` inside.

### Admin bootstrap and recovery
- `private.bootstrap_admin(email)`: `execute` is revoked from everyone except the database owner
  (`postgres`, which is what the dashboard SQL Editor runs as). It fails if an active admin already exists.
  It sets that profile to `admin` and writes an `audit_log` row. The profile-protection trigger lets a
  change through only when `is_admin()` is true, or when this function sets a transaction-local flag
  (`set_config('portal.bootstrap', 'on', true)`). So the first admin can be created on a fresh database,
  and no client can ever take that path. (Review round 1.)
- Recovery when the only admin loses their TOTP devices: as the Supabase **project owner**, in the
  dashboard, remove the user's MFA factors (Authentication → Users → the user, or in the SQL Editor
  `delete from auth.mfa_factors where user_id = '<id>'`). Then sign in and enrol again.
  This makes the **Supabase account itself** the root of trust, so it must have its own MFA
  (section 8).

### Tests
SQL tests (pgTAP with the Supabase CLI, `supabase/tests/`) for each policy and RPC, run as each of
these callers:
- an admin with fresh aal2;
- an admin with aal2 but TOTP older than 12 hours;
- an admin with aal1;
- technician A (current assignment) and technician B (no assignment);
- technician C (assignment ended);
- an inactive technician;
- a session older than 30 days, or a token not refreshed for more than 7 days (this does not cover a
  client that refreshes after the idle period: see section 4, "Sessions");
- `anon`.

The key cases:
- B never sees A's projects, visits or hours.
- C keeps their own `hours_report` rows but loses the project, client and visits.
- No technician can read `client_admin_notes`, `project_admin_notes` or a colleague's profile row,
  through any client.
- The stale-TOTP and aal1 admins get nothing admin-only.
- The inactive technician's `check_out` fails.
- No location value appears in `audit_log` after a check-in, an admin edit or the 90-day purge.
- `bootstrap_admin` works on a fresh database, fails once an admin exists, and cannot be executed by
  `authenticated`.
- Review round 2:
  - two real sessions (dblink, `05_concurrency.test.sql`): an assignment ended during a check-in or a
    visit insert never leaves an open entry or a scheduled visit on the ended assignment, in both
    orders;
  - fractional entries: technician, project and weekly totals come from raw seconds;
  - direct deletes of time entries are refused for every role; `void_time_entry` needs a reason, and
    `audit_log` keeps it.
- Review round 3 (`06_round3.test.sql`, race 5 in `05_concurrency.test.sql`):
  - admins cannot insert an open entry, reopen one (on an ended or a current assignment), or edit an
    open entry without closing it, also while a termination is in progress;
  - check out, check in again, then a delayed retry of the first checkout: the retry returns the first
    result unchanged and the new shift stays open; another technician's entry id fails;
  - deleting a visit is refused for every role; cancelling a visit with a closed and an open linked
    entry works, both keep their link, and the technician can still check out.

Run with `npm run test:db` (`supabase test db`) after `npx supabase db reset`.

**Auth smoke test** (`npm run test:portal-auth`, `scripts/portal-auth-smoke.mjs`, local stack only):
public sign-up is rejected; an invited user accepts the invite, sets a password and is bootstrapped
to admin; password sign-in is `aal1` and gets no admin data; TOTP enrol, challenge and verify give
`aal2` with a fresh `totp` amr entry and `session_id`; admin data then comes back through the Data
API; a wrong code is refused. The local Auth settings in `supabase/config.jsonc` match staging and
production: sign-ups off, "Confirm email" on, TOTP enrol and verify on.

Local stack note: `supabase link` caches the hosted service versions in `supabase/.temp`. If
`supabase start` then fails to pull a PostgREST image tag that is not published, delete
`supabase/.temp/rest-version` (the link itself stays) and start again.

---

## 3. Routes and screens

Mobile layout: a top bar with the logo on its light plate, the page title and an avatar menu, plus a
**bottom tab bar** (Today · Projects · Calendar · Hours · More). Tap targets are at least 44 px.
On desktop (≥ 1024 px) the tab bar becomes a left sidebar.

| Route | Who | Mobile view |
|---|---|---|
| `/portal/login` | public | Logo, email field, "Email me a link" (primary) and "Use password" (switch). Generic errors only, so it never reveals whether an email exists |
| `/portal/auth/confirm` | public route handler | Verifies the `token_hash` from the email (magic link, invite, recovery), sets the session cookie, then redirects. No UI |
| `/portal/auth/set-password` | signed in | After an invite or recovery: set a password (optional for technicians) |
| `/portal/mfa` | signed in | Admins without a factor: QR code + manual key + 6-digit check. Admins with a factor: 6-digit check only |
| `/portal` (Today) | all | **Technician:** a big check-in/check-out card on top (live timer when checked in, project name, "Check out" button), then today's visits as cards (time, client, address with "Open in Maps", services). **Admin:** the same plus "Who's on site now" (open entries), today's visits for all technicians, and alerts (open more than 12 h, visits without a technician) |
| `/portal/projects` | all | Search + status filter chips; a list of cards (title, client, city, status badge, next visit). Technicians see only assigned projects. Admin: "+" floating button |
| `/portal/projects/new` | admin | One-column form: client (pick or create inline), address, services (checkbox chips), status, scope, internal notes, assigned technicians |
| `/portal/projects/[id]` | admin, assigned tech | Header (title, status, client tap-to-call / email), address + Maps link, services, scope, upcoming visits, notes log with an "Add note" field, my time entries on this project. **Sticky bottom bar: "Check in" / "Check out"**. Technicians get a status button limited to "Start (In progress)" and "Mark completed". Admin also sees internal notes, all technicians' time, and Edit / Assign / End assignment / Schedule visit |
| `/portal/projects/[id]/edit` | admin | Same form as new |
| `/portal/calendar` | all | `?view=week\|month&date=YYYY-MM-DD&tech=<id>`. **Mobile week view** = a day-strip on top plus an agenda list for the picked day (not a 7-column grid). **Mobile month view** = a compact grid with a dot per visit; tapping a day opens its agenda. Admin: technician filter (one tech or all, colored by `calendar_color`); tapping a visit opens a bottom sheet with "Reschedule" (date + start/end pickers + technician), "Cancel visit". On desktop the admin can also drag a visit in the week grid. Technicians: own visits, read-only |
| `/portal/hours` | all | Week picker (← this week →), total hours, then a day-by-day list of entries (project, in, out, duration, a pin icon if a location was stored). Technicians: own entries only. Admin: filters for technician, project and date range, totals by technician / project / week, "Fix" on an entry (bottom sheet, reason required), and **Export CSV** |
| `/portal/hours/export` | all (RLS-scoped) | Route handler that returns `text/csv` for the current filters. Cells starting with `= + - @` get a leading `'` (CSV injection) |
| `/portal/team` | admin | A list of staff (name, role, active badge, MFA on/off). "Invite technician" (name, email, phone, role) |
| `/portal/team/[id]` | admin | Edit name, phone, color, role; Deactivate / Reactivate; a list of assigned projects |
| `/portal/account` | all | My name and phone, change password, MFA status (admins: manage factors), sign out, "Install app" hint |
| `/portal/offline` | all | Shown by the service worker when there is no network |

Data is read in server components with the user's session (RLS applies). Writes are server actions
validated with `zod`, and each one checks the session and role again. The only browser-side Supabase
use is for auth-only steps where the API requires it (MFA enrolment QR code).

Location at check-in/out: on the button press only, the client calls
`navigator.geolocation.getCurrentPosition` once (timeout 8 s, `maximumAge: 0`). If the user refuses or
it times out, the check-in goes ahead without a location. No `watchPosition`, no background
tracking, no location anywhere else. The first time, a short explainer says what is stored and who
sees it (the technician and the admins).

---

## 4. Auth flow and security rules

### Sign-in
- **Invite-only.** Public sign-ups are off in Supabase. An admin invites from `/portal/team` (a server
  action that uses the secret key, see below). The invite email links to `/portal/auth/confirm`, then
  to `/portal/auth/set-password`.
- **Magic link** (default for technicians) or **email + password** (min. 12 characters).
- Email links use `token_hash` + `verifyOtp` on our own `/portal/auth/confirm` route (the PKCE/SSR
  pattern), so they work on a phone even when the link opens in a different browser than the one
  that asked for it.
- Login, magic link and reset show the same message whether or not the email exists.

### MFA
- **Admins must use TOTP** (authenticator app). After sign-in, an admin at `aal1` is sent to
  `/portal/mfa` and cannot reach any other portal page. The RLS helper `is_admin()` also requires
  `aal2`, so the API is closed too, not only the UI.
- **Step-up:** if an admin's last TOTP check (the `amr` claim timestamp) is older than 12 hours, the
  database denies admin access (`is_admin()`, section 2). The proxy reads the same claim and sends the
  admin to `/portal/mfa` to verify again, so they see a prompt, not empty pages.
- **One admin for now (owner decision):** the owner enrols TOTP on **two devices** (phone + a backup
  device). If both are lost, the owner recovers as Supabase project owner from the dashboard
  (section 2, "Admin bootstrap and recovery"). Technicians may enable MFA but it is not required.

### Sessions (Supabase Free plan: limits enforced by the app and the database)
- Access token (JWT) lifetime: 1 hour (Supabase default), refreshed by `@supabase/ssr` in the proxy.
- Technicians stay signed in on their phone (refresh token) until they sign out or are deactivated,
  or until the limits below hit. Admins also get the 12-hour MFA step-up above.
- **What the Free plan guarantees: the 30-day time-box only.** It is measured from the
  `auth.sessions` row (when the session was created), not from the token's issue time, because every
  refresh issues a new token. Enforced in two places:
  - in the database, through `private.session_ok()`, so it applies to every query;
  - in the proxy, which signs the user out and redirects to login.
- **The 7-day inactivity timeout is not guaranteed on Free** (review round 4 of step 3). The database
  and the proxy refuse a token that was not refreshed for 7 days, but on Free, Supabase Auth has no
  inactivity timeout: a client returning after 8 idle days can refresh its session first, which
  moves `refreshed_at`, and the database cannot tell that apart from steady use. A real inactivity
  timeout needs Supabase **Pro**'s native setting (Auth → Sessions → inactivity timeout, 7 days),
  together with its time-box (30 days). No workaround is built for Free. This is in "Later"
  (section 10): **move to Pro before onboarding employees.**
- **Lost or stolen phone: deactivate, don't wait for a timeout.** Deactivation is the immediate
  protection, on Free and on Pro: it sets `profiles.active = false` (RLS shuts all data off at once)
  **and** bans the user through the admin API, which revokes their refresh tokens. Reactivate after
  the technician signs in on a new device.
- Server code authorizes with `supabase.auth.getUser()` / `getClaims()` (verified), never with
  `getSession()` alone.

### Secrets and environment variables
| Variable | Where | Exposed to the browser? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `.env.local`, Vercel | yes (safe) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `.env.local`, Vercel | yes (safe: RLS protects the data) |
| `SUPABASE_SECRET_KEY` | `.env.local`, Vercel (Production and Preview, each with its own project's key), **marked Sensitive** | **never** |
| `CRON_SECRET` | Vercel Production only (keep-alive job, section 8), **marked Sensitive** | **never** |

- No secrets in the repo. `.env*` is already in `.gitignore`. Add `.env.example` with the **names only**
  (and a `!.env.example` line in `.gitignore`).
- The secret key is used in exactly one file, `app/(portal)/portal/_lib/supabase/admin.ts`, which
  starts with `import "server-only"`. It is used only for invite, ban and unban, after checking that the caller is
  an admin at `aal2`.
- Preview and local use a **staging** Supabase project; Production uses the **production** project.
  Vercel env vars are scoped per environment, so a preview can never touch real data.

### HTTP headers for `/portal/*` (in `next.config.ts` `headers()`)
- `X-Robots-Tag: noindex, nofollow, noarchive`
- `Cache-Control: private, no-store` on pages and the CSV export
- `Referrer-Policy: no-referrer`
- `X-Frame-Options: DENY` / CSP `frame-ancestors 'none'`
- `Permissions-Policy: geolocation=(self), camera=(), microphone=()`
- A Content-Security-Policy for the portal (self + the Supabase project URL for `connect-src`), no
  analytics origins.

---

## 5. Keeping the public site unaffected

1. **Separate root layouts with route groups.** Today `app/layout.tsx` is the only root layout and it
   carries the navbar, footer, Google Analytics, JSON-LD, Lenis and the cream body. It moves to
   `app/(site)/layout.tsx`, with every public route folder moved into `app/(site)/`. **URLs do not
   change** (route groups do not appear in the URL). The portal gets its own root layout,
   `app/(portal)/layout.tsx`, with its own `<html>`/`<body>`, fonts and CSS, and no GA, Lenis, GSAP,
   navbar or footer.
   - `robots.ts`, `sitemap.ts`, `api/contact`, `opengraph-image.tsx` and `icon.png` stay at the `app/`
     root. (Step 1 finding: inside a route group, Next 16 adds a hash to metadata routes, e.g.
     `/icon-12o0cb.png`, so `/icon.png` and `/opengraph-image` would 404.) Side effect: the home page's
     `og:image` no longer carries the file-based `?<hash>` and `og:image:type`, and now matches every
     other page (`/opengraph-image`, 1200×630). The portal layout sets its own icons.
   - With no `app/layout.tsx`, unknown URLs render `app/global-not-found.tsx`
     (`experimental.globalNotFound`). It wraps Next's default 404 in the site's document
     (`app/components/SiteDocument.tsx`, shared with `app/(site)/layout.tsx`), so the 404 page is unchanged.
   - A move between two root layouts is a full page load, which is fine because nothing links
     between them.
   - A shared `app/styles/tokens.css` (the `@theme` color and font tokens) is imported by both
     `globals.css` and `portal.css`, so the portal matches the site's night palette, Archivo/Inter,
     brand-orange CTAs and the logo on its light plate, without loading the site's CSS.
2. **The proxy runs only on `/portal`.** Next 16 renamed `middleware.ts` to `proxy.ts` (check the
   installed docs before writing it). Its `matcher` is `['/portal/:path*']` minus static files, so public
   requests never run it and their caching stays the same.
3. **No shared client bundles.** Supabase packages and portal components are imported only under
   `app/(portal)/`. An ESLint `no-restricted-imports` rule enforces both directions:
   - files outside `app/(portal)/` cannot import `@supabase/*` or anything in `app/(portal)/`;
   - portal files cannot import `app/components/motion/*`, `gsap` or `lenis`.
   After every portal step: compare the `next build` route table for public pages (First Load JS must
   not grow) and grep the public pages' chunks for `supabase`.
4. **Noindex, three layers:** `metadata.robots = { index: false, follow: false, nocache: true }` in
   the portal layout, the `X-Robots-Tag` header, and `/portal` is left out of `sitemap.ts`.
   We do **not** add `Disallow: /portal` to `robots.txt`: it would advertise the path, and it
   would stop crawlers from seeing the noindex.
5. **Never linked.** No link from any public page, footer or sitemap. Staff use a bookmark or the
   installed app.
6. **Separate PWA.** The portal's manifest (`/portal/manifest.webmanifest`, `scope` and `start_url`
   `/portal/`) and service worker (`/portal/sw.js`, scope `/portal/`) cannot control public pages.
   The site's `site.webmanifest` stays as is.

---

## 6. PWA

- Manifest: name "HSI Portal", `display: standalone`, `theme_color` night ink `#0A1622`, icons made
  from the existing icon (192, 512, maskable). The logo file itself is not changed.
- Service worker, hand-written (no plugin): it precaches the app shell, the offline page and icons.
  Pages and API answers use network-first and are **never cached**, since they are private data.
  Phase 1 needs a connection to check in, and says so clearly when there is none. An offline check-in queue is
  a later phase.
- iOS: `apple-mobile-web-app-capable` meta, a touch icon, and an "Add to Home Screen" hint on
  `/portal/account`, since iOS shows no install prompt.

---

## 7. Build order

Each step is one branch, small commits, a Vercel preview, then `/codex:adversarial-review`
(AGENTS.md) before merging.

| # | Step | How to test on the preview |
|---|---|---|
| 0 | **Owner setup** (section 8): staging project, env vars in Vercel Preview | Vercel shows the three variables for Preview |
| 1 | **Route-group split**: move the site into `app/(site)/`, no visual change | Every public URL, redirect, `sitemap.xml`, `robots.txt`, OG image, favicon and 404 look exactly as before; same Lighthouse score and First Load JS |
| 2 | **Portal shell**: `app/(portal)/layout.tsx`, `tokens.css`, a static `/portal/login` page, `proxy.ts` with the matcher, headers, ESLint boundary rule | `curl -I /portal/login` shows `X-Robots-Tag`; the page source has `noindex`; public chunks have no Supabase; `npm run lint` fails on a test import across the boundary |
| 3 | **Database**: `supabase/migrations/0001_portal.sql` (enums, tables, triggers, helpers, RLS, RPCs, bootstrap function, audit trigger with location stripped, 90-day `pg_cron` purge, services seed) + pgTAP tests | `supabase test db` passes locally; migration applied to staging; Security Advisor shows no RLS warnings |
| 4 | **Auth**: login (magic link + password), `/auth/confirm`, set password, sign out, session refresh in the proxy | On the preview: a staging user signs in both ways on a phone; a signed-out visit to `/portal` redirects to login |
| 5 | **MFA**: enrol, verify, aal2 gate, 12-hour step-up | A staging admin cannot pass `/portal/mfa` without a code; with an `aal1` session, admin data comes back empty |
| 6 | **Team**: list, invite, edit, deactivate/reactivate | Invite a test email → it receives the email → sets a password; deactivating it kills its session on the phone |
| 7 | **Projects**: clients, projects, services, assignment, notes log | A technician sees only assigned projects, and no admin notes even through a direct Data API call; ending an assignment removes access but keeps their hours; the admin sees all |
| 8 | **Calendar**: visits, week/month views, reschedule (sheet on mobile, drag on desktop) | Reschedule on a phone; the technician's calendar updates; overlapping visits show a warning |
| 9 | **Check-in/out + Today**: RPC functions, location prompt, timer, 12-hour warning | Check in with location allowed, then denied; a second check-in is refused; times come from the server |
| 10 | **Hours report + CSV** | Totals match a hand-made sum for a test week; the CSV opens in Excel/Sheets; a technician's CSV holds only their own rows |
| 11 | **PWA**: manifest, icons, service worker, offline page | Install on Android and iOS; airplane mode shows the offline page; public pages are not under the service worker (DevTools → Application) |
| 12 | **Hardening**: CSP, `audit_log` review screen, keep-alive cron (section 8), `/security-review` | No CSP errors in the console; the security review is clean; the keep-alive job shows a daily 200 in the Vercel logs |

Production goes live after step 12: run the same migration on the production project, set the
Production env vars, run `bootstrap_admin` for the owner, then invite the technicians.

---

## 8. What you set up yourself in Supabase (and Vercel)

Do these in the dashboards. **Never paste keys or passwords into chat.** Keys go straight from the
Supabase dashboard into Vercel and into your own `.env.local`.

0. **Protect the accounts that are the root of trust.** Turn on MFA for your Supabase account, your
   Vercel account and your GitHub account. As the only admin, your Supabase account is also the
   recovery path for the portal (section 2).
1. **Create two projects** on the **Free plan**: `hsi-portal-staging` and `hsi-portal-prod`, region US
   East. Free allows two active projects per organization, so these use up that limit. Save each
   database password in your password manager.
2. **Auth → Sign In / Providers → Email:** enabled, "Confirm email" on.
   **Turn off "Allow new users to sign up"** (invite-only). Minimum password length: **12**.
3. **Auth → URL Configuration**
   - Site URL: staging `http://localhost:3000/portal`, production `https://www.hudsonsmartinstalls.com/portal`.
   - Redirect URLs: the app sends `<its own origin>/portal` as the redirect, so add each base both exactly
     and with `/**`. On **staging**: `http://localhost:3000/portal`, `http://localhost:3000/portal/**`,
     `https://*-<your-vercel-team>.vercel.app/portal` and `https://*-<your-vercel-team>.vercel.app/portal/**`.
     On **production** only `https://www.hudsonsmartinstalls.com/portal` and
     `https://www.hudsonsmartinstalls.com/portal/**`. A redirect that is not on the list falls back to the
     Site URL, so a forged Host header cannot send sign-in links to another domain.
   - Locally, open the portal at `http://localhost:3000`, not `127.0.0.1`: Next rewrites loopback hosts to
     `localhost` in proxy redirects, and the session cookie is bound to the host.
4. **Auth → Email Templates** (both projects): change the Magic Link, Invite and Reset Password links to
   `{{ .RedirectTo }}/auth/confirm?token_hash={{ .TokenHash }}&type=<email|invite|recovery>` (`email` for
   the magic link; the confirm route also accepts the older `magiclink`). The full text of the three
   templates is in `supabase/templates/` (the local stack uses the same files).
5. **Auth → SMTP:** set up custom SMTP (the built-in sender is rate-limited and only for testing).
   You can use the same provider as the contact form. Type the credentials in the dashboard only.
6. **Auth → Multi-Factor:** TOTP enabled (on by default).
7. **Auth → Sessions:** a Pro setting, so skip it on Free. On Free, the app and the database enforce
   only the 30-day limit; the 7-day inactivity timeout is not guaranteed (section 4). On Pro, set the
   time-box to 30 days and the inactivity timeout to 7 days here.
8. **Auth → Attack Protection:** CAPTCHA (Cloudflare Turnstile) for login if you want it.
   Leaked-password protection is Pro-only, so skip it for now.
9. **API keys:** in Project Settings → API Keys, copy the **publishable** and **secret** keys and paste them
   directly into:
   - Vercel → Project → Settings → Environment Variables: the staging values scoped to **Preview**
     (and Development), the production values scoped to **Production**. Mark `SUPABASE_SECRET_KEY` as
     **Sensitive**.
   - Your local `.env.local` (staging values). It is already gitignored.
10. **Supabase CLI** on your machine: run `! npx supabase login` and `! npx supabase link --project-ref <staging-ref>` in this session
    yourself. The token stays in your keychain, and migrations can then be pushed without anyone handling keys.
11. **First admin** (after step 3's migration is applied): Auth → Users → "Invite user" with your email
    and accept it. Then, in the SQL Editor, run `select private.bootstrap_admin('<your email>');`.
    It works only while no admin exists. Sign in and enrol TOTP on **two devices**.
12. **Vercel → Deployment Protection:** keep Vercel Authentication on for previews.
13. **Free-plan project pausing.** Supabase pauses a Free project after **7 days without activity**. A
    paused project returns errors until you restore it from the dashboard, which takes a few minutes.
    After a long pause, restoring from the dashboard may no longer be possible, so check the current
    policy in the Supabase docs when you set it up.
    - **Production:** daily staff use normally keeps it awake, but a slow holiday week would not. In
      step 12 we add a **Vercel Cron job (once a day, allowed on Hobby)** that calls a
      `/portal/api/keepalive` route. The route checks a `CRON_SECRET` header (an env var you set in
      Vercel yourself) and runs one tiny read through a `ping()` RPC, so the project always has activity.
      The route returns nothing else and is `noindex`.
    - **Staging:** no keep-alive. If it pauses, restore it from the dashboard before testing a preview.
    - Move production to Pro (about $25/month) when the portal becomes business-critical, at the
      latest when payroll depends on it (section 10). Pro does not pause, and it adds daily backups,
      session settings and leaked-password protection.
14. **Weekly backup (Free has no backups).** Once a week, run on your own machine
    `npx supabase db dump --linked -f <backup folder>/hsi-portal-<date>-schema.sql` and the same command with
    `--data-only` into a second file. Keep the files **outside the repo**, on an encrypted drive or
    password-manager vault. They contain client contacts and staff data. Link to the production project for
    this (`npx supabase link --project-ref <prod-ref>`), then back to staging. Once, restore a dump into
    staging to prove that it works. A `scripts/backup-portal.ps1` wrapper can come in step 12. It must
    never write inside the repo.

---

## 9. Owner decisions (2026-12-14)

| # | Topic | Decision | Where it lands |
|---|---|---|---|
| 1 | Rescheduling | **Admin only** in phase 1. Technicians see their calendar read-only | `visits` RLS, `/portal/calendar` |
| 2 | Project status | Technicians can set **only `in_progress` or `completed`** | `set_project_status` RPC, project screen |
| 3 | Location retention | **90 days**, then nulled by a nightly job | `pg_cron` purge; location kept out of `audit_log` |
| 4 | Client contact details | Technicians see phone and email **only on current assignments** | `clients` RLS; admin notes in `client_admin_notes` |
| 5 | Supabase plan | **Free** to start. The 30-day session limit is enforced by the app and the database; the 7-day inactivity timeout is **not guaranteed on Free** and needs Pro (move to Pro before onboarding employees). Lost phone: deactivate. A production keep-alive, a weekly `pg_dump` | Sections 4, 8 and 10 |
| 6 | Hours | **Raw check-in to check-out**, no breaks or overtime in phase 1 | `hours_report`; payroll in "Later" |
| 7 | Admins | **One admin** (the owner), TOTP on two devices, recovery as Supabase project owner | Sections 2, 4 and 8 |

Review round 1 (Codex adversarial review, 2026-12-14) was applied to this version: admin-only data moved
to separate tables, MFA freshness and session limits enforced in the database, assignments end
instead of being deleted, location kept out of the audit log, `check_out` requires an active account,
and a first-admin bootstrap function.

Review round 2 (Codex adversarial review of step 3, 2026-12-14), applied in
`supabase/migrations/0002_portal_fixes.sql` (0001 was already on staging): `check_in` and visit
scheduling lock the assignment row, `hours_report` totals come from raw seconds, time entries are
voided with a reason instead of deleted, and the local Auth config matches the hosted projects
(sign-ups off, TOTP on) with an Auth smoke test.

Review round 3 (2026-12-14), applied in `supabase/migrations/0003_portal_fixes.sql` with owner
decisions: admin corrections can only produce closed entries; `check_out` takes the entry id and is
idempotent; visits are cancelled, never deleted.

Review round 4 (2026-12-14), the last for step 3: `supabase/migrations/0004_portal_visit_links.sql`
links time entries to visits with a composite key (same technician and project) and refuses moving a
visit that has time entries (`07_visit_links.test.sql`). Staging had no mismatched rows before it was
applied. The 7-day inactivity finding is deferred and documented instead (section 4, "Sessions", and
section 10): Free guarantees only the 30-day limit.

---

## 10. Later (not phase 1)

- **Payroll, when employees are hired.** Raw hours are fine while technicians are contractors or the
  owner. Before anyone is on payroll, add:
  - breaks (unpaid meal periods) and overtime rules (federal FLSA weekly overtime over 40 hours, plus any New
    Jersey rules), and rounding rules, if any;
  - an approved/locked state per pay week, so corrections after approval are visible;
  - an export in the payroll provider's format;
  - a check of how long time records must be kept.
  Confirm the legal details with an accountant or payroll provider, not from this plan.
- Technicians proposing a reschedule (a request the admin approves).
- An offline check-in queue in the service worker.
- A second admin, once there is someone to trust with it. That person also enrols TOTP on two devices.
- Moving production to Supabase Pro (section 8, item 13).
- **Move to Pro before onboarding employees**, and turn on Auth → Sessions there: inactivity timeout
  7 days, time-box 30 days. Until then only the 30-day limit is guaranteed (section 4, "Sessions"),
  and a lost phone is handled by deactivation (ban + `active = false`).
