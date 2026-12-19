# P10 — University Technology Festival Management System

A full-stack MERN application for a three-day university technology festival,
built for **CSC336 (P10)**: Task 1 (festival, events, roles, stored clock)
Task 2 (entries, teams, waiting lists, notices) and Task 3 (program,
venues, scheduling, invoices/payments/refunds, attendance, judging,
results, appeals, cancellation, audit), updated in the same
repository as each 24-hour requirement arrives.

- **Profile ID:** `P10` · **Timezone:** `Asia/Karachi` · **Currency:** PKR
- **Frontend:** React, Vite, React Router, Tailwind CSS, Axios, React Context, React Hook Form, Lucide icons
- **Backend:** Node.js, Express, MongoDB, Mongoose, JWT, bcryptjs, Zod
- **Database:** MongoDB Atlas in production; any MongoDB connection string works locally

## Views (11 distinct, directly accessible, preserved on refresh)

| # | View | Route | Who |
|---|------|-------|-----|
| 01 | Home | `/` | Public |
| 02 | Events | `/events` | Public |
| 03 | Event Details | `/events/:code` | Public (drafts: owner + administrator only) |
| 04 | Sign In | `/sign-in` | Public |
| 05 | Register | `/register` | Public (participants only) |
| 06 | Participant Dashboard | `/participant` | Participant |
| 07 | My Profile | `/profile` | Participant |
| 08 | Organizer Dashboard | `/organizer` | Organizer |
| 09 | Manage Events | `/organizer/events` | Organizer |
| 10 | Admin Dashboard | `/admin` | Administrator |
| 11 | Users | `/admin/users` | Administrator |
| 12 | My Entries | `/my-entries` | Participant |
| 13 | My Teams | `/my-teams` | Participant |
| 14 | Invitations | `/invitations` | Participant |
| 15 | Notices | `/notices` | Signed-in users |
| 16 | Event Entries | `/organizer/events/:code/entries` | Organizer (own events) |

Judges sign in and see their account identity at `/judge`, with no organizer
or administrator privileges. Home and Events are in every menu, role-specific
destinations appear after sign-in, and every signed-in menu has Sign Out.
Action labels follow the brief: Register, Sign In, Sign Out, Create Event,
Save, Publish, Unpublish, Create User, Advance Clock. Events are identified
by their codes.

## Festival rules implemented

- **Home:** festival title, three festival dates, profile ID, current
  festival time (stored clock), total published events, next three
  registration deadlines (closing strictly after the clock, earliest first,
  code ascending as text on ties) with links, Browse Events, Register, Sign In.
- **Events catalog:** title search (trimmed, case-insensitive substring),
  format and state filters applied together with search, sorting, total
  matching count before pagination, six results per page, Clear Filters,
  empty state. Each result shows code, title, format, fee, closing time,
  state. Default order is Upcoming, Closed, Open; within a state earliest
  closing first; equal closing times by code ascending as text. Explicit fee
  or closing-time sorts (either direction) replace state grouping, ties by
  code. Changing any filter or sort returns to page one.
- **Register:** name, email, password, university, academic division A/B/C.
  Public registration creates participants only (role forced on the backend).
- **Participant Dashboard:** open events + personal details. **My Profile:**
  name and university only; the backend rejects role/email/division changes.
- **Organizer Dashboard:** owned-event counts by state including drafts.
  **Manage Events:** search owned events by title or code; create, edit,
  publish, unpublish subject to the rules below.
- **Admin Dashboard:** configure festival title, first date and initial
  clock; Advance Clock; account totals by role; festival-wide event totals
  by state; all events (view only). **Users:** create Organizer/Judge
  accounts, search by name or email, filter by role.
- **Calendar and clock:** three consecutive calendar days from the first
  date. The stored clock advances only when the administrator selects a
  later date and time. Pakistan time, one-minute precision throughout.
  Opening precedes closing; closing is strictly before 00:00 on the first
  festival date (Asia/Karachi). Settings changes that would invalidate
  existing events are rejected. The first publication permanently locks the
  festival dates. All dashboards show the stored clock.
- **Event records:** unique immutable code (uppercase English letters and
  digits only), nonblank title and description, format Workshop or
  Competition, capacity 1–26 whole entries (one entry is a workshop attendee
  or a competition team), entry fee PKR 0–4,500 in whole rupees, opening and
  closing times. New records are drafts. Only the owner may edit, publish or
  unpublish. Drafts are visible only to their owner and the administrator.
  Publication and unpublication are permitted only before opening. After a
  published event opens, only title and description remain editable. Drafts
  may be rescheduled.
- **Assigned publication constraint:** among published competitions with the
  same entry fee, at most two registration windows may be open at any one
  instant, across the full calendar including future windows. Workshops are
  exempt. Violating publications/edits are rejected before saving, so the
  previously published record and all counts are preserved. Unpublishing
  releases its place immediately. Windows meeting exactly at a closing time
  do not overlap.
- **States:** Upcoming before opening, Open from opening until immediately
  before closing, Closed from closing onward — always derived from the
  stored clock, so one clock advance can cross several boundaries and every
  listing, detail page and dashboard total agrees after refresh.
- **Access:** emails unique across roles after trimming and ignoring case.
  Unauthorized actions, including direct access to restricted records, are
  rejected with a reason and no data change. Sign-out ends restricted access.

## Project structure

```text
p10-university-technology-festival/
├── backend/
│   ├── scripts/seedAdmin.js, seedDemo.js
│   ├── api/index.js        (Vercel serverless entry)
│   ├── test/               (rule tests)
│   └── src/
│       ├── config/ controllers/ middleware/ models/
│       ├── routes/ utils/ validation/
│       ├── app.js
│       └── server.js
├── frontend/
│   └── src/
│       ├── components/ context/ pages/ services/ utils/
├── render.yaml
└── package.json
```

## Local setup

### 1. Backend environment

```bash
cp backend/.env.example backend/.env
```

Fill in real values (see `backend/.env.example`): `MONGODB_URI`,
`JWT_SECRET` (at least 32 characters), `CLIENT_URL`, the `ADMIN_*` values,
and the `ORGANIZER1_*` / `ORGANIZER2_*` demo-seed values. Choose the
passwords yourself. Never commit `backend/.env` or share the MongoDB
password, JWT secret, or account passwords.

### 2. Frontend environment

```bash
cp frontend/.env.example frontend/.env
```

```env
VITE_API_URL=http://localhost:5000/api
```

### 3. Install dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 4. Seed the submission demo

```bash
npm --prefix backend run seed:demo
```

This creates the configured festival (clock ten days before the first
festival date — at least seven days, as required), the administrator, two
organizers, and eight published events covering both formats and all three
states (2 Closed, 2 Open, 4 Upcoming), respecting the publication
constraint and the closing-before-festival rule. Re-running updates by
email/code without duplicating. `npm --prefix backend run seed:admin`
creates only the administrator and default settings.

### 5. Run locally

```bash
npm run dev:backend    # terminal 1
npm run dev:frontend   # terminal 2
```

Open `http://localhost:5173`.

### 6. Tests

```bash
npm test               # backend rule tests, 13/13 (node:test)
npm run build          # frontend production build
```

## Deployment (live over HTTPS)

- **Frontend:** https://p10-university-technology-festival-three.vercel.app
  (Vercel, root directory `frontend`)
- **Backend API:** https://p10-university-technology-festival.vercel.app/api
  (Vercel serverless, root directory `backend`, entry `backend/api/index.js`)
- **Database:** MongoDB Atlas (`p10_festival`)
- Pushing to `main` redeploys both Vercel projects automatically.
- A workshop (**AIW2**) and a competition (**HACK2**) are left **Open**
  for registration testing; the festival clock stands at 29 Dec 2026,
  09:00 PKT, at least seven days before the festival dates (08–10 Jan 2027).

Backend environment on Vercel: `MONGODB_URI`, `JWT_SECRET` (at least 32
characters), `JWT_EXPIRES_IN`, `CLIENT_URL` (deployed frontend origin;
the deployed origin is also allowed in code), `NODE_ENV=production`, and
the `ADMIN_*` / `ORGANIZER1_*` / `ORGANIZER2_*` seed values. Frontend
environment: `VITE_API_URL=https://p10-university-technology-festival.vercel.app/api`
(the deployed build also falls back to this API when no usable
`VITE_API_URL` is set). Atlas Network Access must allow the backend host.

## Submission status

- [x] Complete application hosted over HTTPS; tested from a fresh browser
      (Home and Events render festival dates, clock and events).
- [x] Configured festival, two organizers, eight published events covering
      both formats and all three states.
- [x] Clock at least seven days before the festival.
- [x] Task 2: entries, teams, waiting lists and notices live; a workshop
      and a competition left open.
- [x] Deployed version pushed to `main`.
- [ ] Privately submit: live URL, repository URL, latest commit ID, and
      dedicated test access for the administrator, both organizers and a
      participant.
- [x] Database credentials kept out of GitHub; test access is listed
      in the Test Access section below at the owner's direction.

## API summary

```text
GET    /api/health
POST   /api/auth/register            Participant only; academic division A/B/C
POST   /api/auth/login
GET    /api/auth/me
PATCH  /api/auth/profile             Participant; name and university only

GET    /api/events?search=&format=&state=&sort=&page=   Published catalog, 6/page
GET    /api/events/home              Total published + next 3 deadlines
GET    /api/events/mine              Organizer: own events + state counts
GET    /api/events/admin/all         Administrator: all events (view only)
GET    /api/events/:code             Published; drafts owner/administrator only
POST   /api/events                   Organizer; always created as draft
PUT    /api/events/:code             Owner only; code immutable
PATCH  /api/events/:code/publish     Owner only, before opening, constraint-checked
PATCH  /api/events/:code/unpublish   Owner only, before opening

GET    /api/admin/users?search=&role=   Administrator only
POST   /api/admin/users                 Administrator; Organizer/Judge only
GET    /api/admin/stats                 Administrator; totals by role/state

POST   /api/registration/events/:code/enter        Participant; workshop entry
GET    /api/registration/events/:code/my-status    Participant; own status
GET    /api/registration/my-entries                Participant; history + allowance
POST   /api/registration/entries/:entryId/withdraw Entrant/captain/owner (reason)
POST   /api/registration/events/:code/teams        Participant; form team (captain)
GET    /api/registration/my-teams                  Participant; teams by code
POST   /api/registration/teams/:teamId/enter       Captain; submit 3-5 members
POST   /api/registration/teams/:teamId/invitations Captain; invite by email
POST   /api/registration/invitations/:id/revoke    Captain
POST   /api/registration/invitations/:id/accept    Recipient only
POST   /api/registration/invitations/:id/decline   Recipient only
GET    /api/registration/my-invitations            Received + sent records
POST   /api/registration/teams/:teamId/transfer-captaincy  Captain
POST   /api/registration/teams/:teamId/leave       Member (unlocked roster)
GET    /api/registration/my-notices                Notices + unread count
PATCH  /api/registration/my-notices/:id/read       Mark one read
PATCH  /api/registration/my-notices/read-all       Mark all read
GET    /api/registration/organizer/events/:code/entries  Organizer; own event

GET    /api/settings
PUT    /api/settings                    Administrator; title, first date, initial clock
POST   /api/settings/advance-clock       Administrator; later time only
```

## Live Deployment

- Live URL: https://p10-university-technology-festival-three.vercel.app
- API: https://p10-university-technology-festival.vercel.app/api

## Test Access

| Role | Email | Password |
| --- | --- | --- |
| Administrator | admin@p10festival.edu | admin123@ |
| Organizer 1 | organizer1@p10festival.edu | ogranizer@123 |
| Organizer 2 | organizer2@p10festival.edu | organizer@111 |
| Participant | participant@p10festival.edu | Participant@2026 |
| Judge 1 | judge1@p10festival.edu | judge@1 |
| Judge 2 | judge2@p10festival.edu | judge@2 |
| Judge 3 | judge3@p10festival.edu | judge@3 |

## Task 2: Entries, Teams and Waiting Lists

- Workshops take individual entries; competitions take team entries
  (3-5 accepted members, captain included). Each entry occupies one place.
- Participants see vacancies, queue size and their own status per event,
  request a place or join the waiting list, and review confirmations,
  history and remaining allowance (maximum 3 confirmed entries).
- Captains form named teams while registration is open, invite registered
  participants by email, revoke invitations, transfer captaincy; members
  may leave while the roster is unlocked.
- Waiting order per event: division B ahead of C ahead of A (division of the
  entrant/captain at submission), earlier requests first within a division.
  Blocked entries keep their position; eligible entries are promoted so no
  place stays vacant while an eligible claim exists. Settlement across open
  events follows earliest closing time, then ascending event code.
- Confirmation or waiting placement locks the roster; withdrawal (entrant,
  captain, or owner with a reason) unlocks it and triggers settlement.
- Notices cover decisions, promotions, withdrawals, waiting-list expiry and
  invitation outcomes, with persistent read status and unread counts.
- Advancing the festival clock expires waiting entries and outstanding
  invitations at every closing time crossed; confirmations stand.
- New views: My Entries, My Teams, Invitations, Notices, and organizer
  Event Entries inspection (own events only).


## Task 3: Program, Payments, Attendance, Judging and Results

- Visitors browse the program by festival day and venue (`/program`);
  published events awaiting allocation are labelled **Unscheduled** and stay
  open for registration; remaining places and queue size are shown.
  Participants see confirmed sessions in time order (`/my-sessions`), with
  waiting and unscheduled commitments separately.
- The administrator maintains venues (unique code, name, positive seats).
  A workshop needs one seat per advertised place; a competition needs five
  seats per team it can admit. Seat reductions that would break an existing
  allocation are rejected.
- Organizers assign each owned event to one venue on one festival day,
  sessions on the hour/half hour between 09:00 and 18:00 PKT. Events may
  move but never revert to unscheduled; back-to-back sessions are allowed;
  venue, confirmed participant and assigned judge cannot overlap.
  Conflicting moves identify affected records without exposing another
  event's roster, leave the program intact, and stale-version changes are
  rejected (optimistic concurrency). Allocation and moves notify confirmed
  participants.
- Each confirmed entry carries one invoice (including entries confirmed
  before Task 3). Confirmation strictly before the registration-window
  midpoint earns a 15% discount; charges round to the nearest rupee,
  halves up. The entrant/captain submits a simulated payment for the full
  balance with a festival-unique reference; the administrator verifies or
  rejects (with reason). Zero-charge invoices are settled immediately.
- Withdrawal refunds: voluntary 80% of the verified payment, organizer
  withdrawal 100%; outstanding balances and pending submissions are voided.
  The administrator settles refunds in installments with distinct
  transaction IDs, never exceeding the unpaid entitlement.
- After registration closes the organizer opens attendance for a scheduled
  event, fixing venue, session and roster. Every confirmed member gets a
  present/absent decision; only fully settled entries may be marked
  present; final attendance is immutable.
- Each scheduled competition has three distinct judges chosen by its
  organizer; assignments fix at the first submitted evaluation. A team
  qualifies only with its captain present and at least 75% of the roster
  present (rounded up). Judges save private drafts and submit whole
  0–100 Design/Execution/Impact scores for eligible teams after attendance
  is final; submitted versions are preserved.
- Ranking: criterion averages weighted Design 20%, Execution 45%, Impact
  35%; ties by Execution average, then original entry order; scores display
  to two decimals. The owner publishes results once every eligible team has
  three evaluations and at least one qualifies; publication versions are
  immutable and publicly selectable.
- The recorded captain of a ranked team may appeal one criterion once,
  within 12 festival hours of first publication. The administrator rules
  with reasons; acceptance certifies a replacement whole score and
  publishes a new ranking version.
- The administrator may cancel a published event until attendance opens:
  venue, judges and active entries are released, entries are recorded
  withdrawn, invitations end, every verified payment becomes fully
  refundable (replacing earlier entitlements), and the public cancellation
  record is preserved. Canceled events cannot reopen.
- Participants inspect statements (fee, discount, charge, verified,
  balance, refund entitlement, installments, refund due); administrators
  retrieve statements by entry ID or payment reference, run reports
  filtered jointly by organizer and event (counts, receipts, refunds,
  net cash retained), and trace allocations, payments, cancellations and
  rulings in the audit log (actor, festival time, before/after; automated
  actions are System).
- Repeating a completed operation never repeats its financial, allocation
  or notification effects; transaction/reference reuse for a different
  operation is rejected.

### Task 3 API operations (base `/api/program`)

```text
GET    /program?day=&venue=                 Public program browse
GET    /program/venues                      Public venue list
POST   /program/venues                      Administrator; create venue
PUT    /program/venues/:code                Administrator; rename/resize
GET    /program/events/:code/allocation     Owner/Administrator; current
PUT    /program/events/:code/allocation     Owner; assign/move (versioned)
POST   /program/events/:code/judges         Owner; 3 distinct judges
GET    /program/my-sessions                 Participant sessions
GET    /program/my-statements               Participant statements
POST   /program/entries/:entryId/payments   Payer; submit full balance
GET    /program/admin/payments?status=      Administrator
POST   /program/admin/payments/:id/verify   Administrator
POST   /program/admin/payments/:id/reject   Administrator; reason required
POST   /program/admin/invoices/:id/refunds  Administrator; installment
GET    /program/admin/statement?entryId=&reference=  Administrator
GET    /program/admin/reports?organizer=&event=      Administrator
POST   /program/admin/events/:code/cancel   Administrator
POST   /program/events/:code/attendance/open     Owner
GET    /program/events/:code/attendance          Owner
PUT    /program/events/:code/attendance          Owner; decisions
POST   /program/events/:code/attendance/finalize Owner
GET    /program/judge/competitions          Judge; assigned only
PUT    /program/judge/evaluations/:entryId  Judge; draft/submit
POST   /program/events/:code/publish-results     Owner
GET    /program/results                     Public; competitions+versions
GET    /program/results/:code?version=      Public rankings
POST   /program/events/:code/appeals        Captain; one criterion, once
GET    /program/my-appeals                  Participant
GET    /program/admin/appeals               Administrator
POST   /program/admin/appeals/:id/rule      Administrator ruling
GET    /program/admin/audit?event=&action=  Administrator audit trace
```

Assessment access exists for administrator, both organizers and a
participant; three judge accounts (`judge1@p10festival.edu`,
`judge2@p10festival.edu`, `judge3@p10festival.edu`) are created by the
demo seed when `JUDGE1/2/3_PASSWORD` are set (see `backend/.env.example`),
or by the administrator under Users. Passwords are submitted privately
and kept out of GitHub.
