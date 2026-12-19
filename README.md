# P10 — University Technology Festival Management System

A full-stack MERN application for a three-day university technology festival,
built to **CSC336 Task 1 of 5 (P10, revised)**.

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
│   ├── test/festivalRules.test.js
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
npm test               # backend rule tests (node:test, no database needed)
npm run build          # frontend production build
```

## Deployment

No live deployment is included in this package; deployment uses the owner's
MongoDB Atlas, Render, and Vercel/Netlify accounts.

### Database — MongoDB Atlas
1. Create or resume an Atlas cluster and a database user for the festival database.
2. Add the backend host to Atlas Network Access.
3. Put the `mongodb+srv://...` string in the backend `MONGODB_URI`.

### Backend — Render
`render.yaml` Blueprint is included. Manual settings: root directory
`backend`, build `npm install`, start `npm start`, health check
`/api/health`. Environment: `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`,
`CLIENT_URL` (exact deployed frontend origin; comma-separate several),
`NODE_ENV=production`, and the `ADMIN_*` / `ORGANIZER1_*` / `ORGANIZER2_*`
seed values. After configuring, run the demo seed once against the
production database from a trusted machine:

```bash
npm --prefix backend run seed:demo
```

### Frontend — Vercel (or Netlify)
`frontend/vercel.json` (React Router rewrites) and `frontend/netlify.toml`
are included. Root/base directory `frontend`, build `npm run build`, output
`dist`, environment `VITE_API_URL=https://your-backend.onrender.com/api`.
Redeploy after changing `VITE_API_URL` (Vite embeds it at build time).

## Submission checklist (within 24 hours of release)

- [ ] Complete application hosted over HTTPS; tested from a fresh browser.
- [ ] Configured festival, two organizers, at least seven published events
      covering both formats and all three states (the demo seed provides 8).
- [ ] Clock at least seven days before the festival (seed sets ten days).
- [ ] Deployed version pushed to `main` in the private GitHub repository.
- [ ] Privately submit: live URL, repository URL, commit ID, and dedicated
      test access for the administrator and both organizers.
- [ ] Passwords and database credentials kept out of GitHub.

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

GET    /api/settings
PUT    /api/settings                    Administrator; title, first date, initial clock
POST   /api/settings/advance-clock       Administrator; later time only
```

## Live Deployment

- Live URL: https://p10-university-technology-festival-three.vercel.app
- API: https://p10-university-technology-festival.vercel.app/api

## Test Access

Dedicated test accounts exist for the administrator, both organizers and a
participant (emails: admin@p10festival.edu, organizer1@p10festival.edu,
organizer2@p10festival.edu, participant@p10festival.edu). Passwords are
submitted privately and are kept out of GitHub.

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
