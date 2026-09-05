# MITS Booking System v2 — Architecture Transition Plan

Target stack: **Neon (Postgres) + FastAPI (backend) + Next.js (frontend) + Zitadel (auth)**

---

## 1. Current system overview

**Backend** (`sample/MITS-BOOKING/backend`): Express 5 + Mongoose 8 + MongoDB, JWT in httpOnly cookie (`jwt`, 5-day), bcrypt password hashing, node-cron daily archival, CORS with credentials.

**Frontend** (`sample/MITS-BOOKING/frontend`): React 19 + Vite 7 + react-router 7, PWA, plain `fetch` with `credentials: 'include'` against `VITE_BACKEND_API`.

### Data model (MongoDB collections)

| Collection | Fields |
|---|---|
| `user` | email, username, password (bcrypt), isDeleted |
| `venue` | name, location, capacity, active |
| `reserve` | userId, venueId, date, slot `"HH:MM-HH:MM"`, reason — **unique(venueId, date, slot)** |
| `history` | same as reserve + timestamps |
| `activeKey` | venueId, userId(null), keyStatus[available/active/returned], takeTime, returnTime |
| `historyKey` | same schema as activeKey |
| `news` | title, description, category[booking/event/system/general] |

### Business rules discovered
- **Time slots**: hardcoded 30-min slots `07:30 → 23:30` (with 1h gaps at 18:00, 19:00, 23:00). Slot stored as start `"07:30"`, display formatted by `formatTime` as `"07:30-08.00"` — **note: this produces a dot instead of a colon, a latent bug to fix in the rewrite**.
- **Archival cron**: 00:09 daily (Asia/Kuala_Lumpur) moves yesterday's `reserve` rows → `history`.
- **Double-booking prevention**: relies on MongoDB unique index + parsing error code 11000 via regex on the error message.
- **Mass booking** (admin): `deleteMany` + `insertMany` all slots for a venue over a date range.
- **Key lifecycle**: one activeKey row per venue; take → status=active; return → writes historyKey then resets.
- **Admin identity**: purely `email === ADMIN_EMAIL` (no roles).
- **Auth guard**: frontend hits `GET /` and `GET /admin`, checks `data.cookies` flag, client-side redirect.

### Full API surface (17 user/admin endpoints + 4 public)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/login`, `/admin/login` | public | JWT cookie issue |
| POST | `/signup` | public | create user (bcrypt) |
| GET | `/logout`, `/admin/logout` | public | clear cookie |
| GET | `/`, `/admin` | auth / admin | session check |
| GET | `/dashboard` | auth | user's reservations + profile |
| GET | `/reservations` | auth | active venues for form |
| POST | `/reservations` | auth | multi-slot booking (insertMany) |
| DELETE | `/reservations/:reserveId` | auth | cancel own booking |
| POST | `/keys/:id/take`, `/keys/:id/return` | auth | key lifecycle |
| GET/POST | `/user` | auth | profile / change password |
| GET | `/admin/dashboard` | admin | venues, today's + yesterday's bookings, users, news |
| POST/PUT | `/admin/venues`, `/admin/venues/:id` | admin | create / toggle venue |
| GET | `/admin/venues/inventories` | admin | inventory list |
| GET | `/admin/active\|past/reservations` | admin | lists (joined + formatted) |
| DELETE | `/admin/reservations/:reserveId` | admin | delete booking |
| POST/DELETE | `/admin/news` | admin | news CRUD |
| GET/POST/DELETE | `/admin/users`, `/admin/users/:id` | admin | user mgmt (soft delete) |
| GET | `/admin/keys` | admin | key stats + history |
| POST | `/admin/bookings` | admin | mass booking |
| GET | `/api/availability?venueId&date` | public | free slots |
| GET | `/api/bookings?venue&sort&status` | public | search bookings |
| GET | `/api/venues?name` | public | venue search |
| GET | `/api/check?venueId&date` | public | slot occupancy grid |

---

## 2. Target architecture mapping

```
[Zitadel] ──OIDC (Auth Code + PKCE)──► [Next.js] ──Bearer token──► [FastAPI] ──SQL──► [Neon/Postgres]
              (roles: user/admin)         (App Router, middleware guards)   (JWKS validation)
```

### 2a. Auth transition (biggest change)
| Current | New |
|---|---|
| Email+password form, bcrypt, JWT in httpOnly cookie | Zitadel hosted login (Authorization Code + PKCE), no passwords stored anywhere |
| `email === ADMIN_EMAIL` | Zitadel role/org grant `admin`; verified from token claims in both Next.js and FastAPI |
| `requireAuth`/`requireAdmin` Express middleware | FastAPI dependencies (`get_current_user`, `require_admin`) + Next.js middleware |
| Frontend session check via `GET /` → `data.cookies` | Next.js `middleware.ts` session check + role check |
| Signup = create Mongo user | Users created in Zitadel (admin), app user row upserted on first login (keyed by Zitadel `sub`) |
| Change-password endpoint | Managed by Zitadel (self-service/account console) — **drop the endpoint** |

### 2b. Data model transition (Mongo → Postgres/Neon)

| MongoDB | Postgres | Notes |
|---|---|---|
| `user` | `users` | id = UUID (Zitadel `sub`), email, username, no password, `deactivated_at TIMESTAMPTZ NULL` instead of isDeleted |
| `venue` | `venues` | id UUID, name, location, capacity, active BOOLEAN |
| `reserve` | `reservations` | **single table with `status TEXT CHECK(status IN ('active','history'))`** instead of two collections — archival becomes an UPDATE (atomic, no row-copy race). Alternative if you want zero logic change: two tables |
| `reserve.slot` | `start_time TIME` | store start time only; end = start + 30 min computed. **UNIQUE(venue_id, date, start_time)** reproduces current behavior exactly |
| `activeKey` | `venue_keys` | UNIQUE(venue_id), status CHECK enum, take/return timestamps |
| `historyKey` | `key_history` | append-only history |
| `news` | `news` | + timestamps |
| hardcoded `timeSlot` array | `time_slots` table (start_time) **or** Python constant | recommend DB table for configurability; keep identical 31 values for parity |
| — | `zitadel_users` or just `users.sub` | tie-in table if you want mapping |
| cron archival | APScheduler in FastAPI lifespan **or** external cron hitting `POST /internal/archive` | see §3 |

---

## 3. Logic transitions (per subsystem)

### A. Double-booking prevention (critical)
**Current**: `insertMany` + catch Mongo `E11000`, regex-extract the failing slot from the error message.

**New**: `INSERT ... ON CONFLICT (venue_id, date, start_time) DO NOTHING RETURNING start_time`. The rows NOT returned are the conflicts → report precisely which slots were taken. Structured, no error-string parsing, no race window. Wrap user + mass bookings in a single transaction.

### B. Availability & check endpoints
- `available_slots(venue_id, date)`: `SELECT start_time FROM time_slots WHERE start_time NOT IN (SELECT start_time FROM reservations WHERE venue_id=$1 AND date=$2 AND status='active')` — same algorithm, parameterized SQL.
- `check_reservations`: LEFT JOIN time_slots × reservations to build the `{time, occupied:{user}}` grid in one query instead of N lookups.
- **Timezone decision**: store `date AS DATE` in Asia/Kuala_Lumpur (school local). Never use `NOW()` server-side without explicit `AT TIME ZONE 'Asia/Kuala_Lumpur'` — Postgres defaults to UTC, and this is the #1 source of off-by-one-day booking bugs.

### C. Archival job (replaces node-cron)
- Cleanest for Neon+FastAPI: a single **idempotent** SQL transaction run daily:
  ```sql
  BEGIN;
  UPDATE reservations SET status='history'
  WHERE status='active' AND date < CURRENT_DATE AT TIME ZONE 'Asia/Kuala_Lumpur';
  COMMIT;
  ```
- Schedule via APScheduler (lifespan startup) — but note: **only works if FastAPI process runs continuously** (Render/Railway/Fly). If you deploy serverless, use an external cron (GitHub Actions / cron-job.org) hitting an authenticated internal endpoint instead.
- Same schedule/timezone as current (00:09 MYT) or simpler `0 0 * * *` — decide whether exact time matters.

### D. Key lifecycle
- Current has a bug-ish reliance on single doc per venue + two sequential writes on return (insert history, then reset). New: wrap in `BEGIN/COMMIT`; take = `UPDATE venue_keys SET status='active', user_id=$1, taken_at=now() WHERE venue_id=$2 AND status='available'` — use `rowcount == 1` as the atomic "did we win" check; return = UPDATE + INSERT history in one transaction.

### E. Mass booking (admin)
- Replace `deleteMany` + `insertMany` with **one transaction**: `INSERT ... ON CONFLICT DO NOTHING` for all slots × days; optionally DELETE first only if the admin intent is "re-own the venue". Validate `dateBegin <= dateEnd` (keep the existing 400).

### F. Admin dashboard aggregation
- Currently 6+ queries with populates. New: either keep 6 simple queries in one endpoint (fine for this scale) or one SQL with CTEs. Date ranges: `today = [CURRENT_DATE, CURRENT_DATE+1)` in school tz — replace the JS `setHours(0,0,0,0)` logic which is already timezone-fragile.
- User list currently excludes admin email → new: `WHERE role <> 'admin'` or `NOT EXISTS` on Zitadel role mapping (decide where roles live: Zitadel grants vs a `users.is_admin` column — recommend Zitadel grants as source of truth, cached in DB for query simplicity).

### G. Serialization / DTO changes
- `_id` → `id`; `userId`/`venueId` → `user_id`/`venue_id` (or keep camelCase in Pydantic schemas via `alias_generator` to reduce frontend churn — **recommend camelCase response models** so the Next.js client barely changes).
- Dates: Mongo `Date` ISO strings → ISO 8601 with explicit tz; slot display formatting moves into Pydantic computed fields.
- Error envelope: current mixed `{error: true, msg}` / `{success: true, msg}` → standardized FastAPI `{detail: ...}` (or keep a consistent `{success, message}` shape via exception handler; **frontend rewrite makes this the right moment to standardize**).
- Replace the `formatTime` dot bug with a proper `end_time = start_time + interval '30 minutes'` computed in SQL or Pydantic.

### H. Frontend transitions (Vite → Next.js)
| Current | New |
|---|---|
| BrowserRouter + manual guards | App Router: `(public)` / `(user)` / `(admin)` route groups; `middleware.ts` checks session + role |
| `credentials: 'include'` cookie | Bearer access token from Zitadel (via Auth.js session), injected in an API client |
| `fetch` scattered in every component | Single `lib/api.ts` client + `openapi-typescript` generated types from FastAPI's `/openapi.json` |
| Client-side auth redirects | Middleware redirects + server components fetch with token |
| Login page forms | Zitadel hosted login redirect (`/login` button); admin = role gate |
| KeyStorage xlsx export | keep client-side `xlsx` in a client component |
| PWA (vite-plugin-pwa) | `next-pwa` if offline support is required |
| useState data fetching | Server components or React Query + RHF/zod for the two forms |

---

## 4. Suggested implementation order

1. **Phase 0 — Foundations**: Neon project + schema (tables, constraints, `time_slots` seed with the exact 31 slots), Zitadel project + app (Web app, Auth Code+PKCE, redirect URIs), roles (admin/user).
2. **Phase 1 — FastAPI backend** (no auth yet): routers for venues, reservations, keys, news, availability, admin; Pydantic schemas (camelCase); transactions; archive job.
3. **Phase 2 — Auth**: JWT validation (JWKS) dependency in FastAPI; Next.js + Auth.js (Zitadel provider); middleware guards; user upsert-on-login.
4. **Phase 3 — Next.js UI**: port all 11 pages, replacing fetch calls with the typed API client.
5. **Phase 4 — Data migration**: script Mongo → Neon (UUID mapping for users/venues, `history` split into status column). Only relevant if the live deployment has real data.
6. **Phase 5 — Hardening**: conflict reporting UX, timezone tests, seed script, deployment (Vercel + Render/Railway/Fly), remove `key.html`/legacy files.

---

## 5. Open questions before implementation

1. **Zitadel**: self-hosted or Zitadel Cloud (zitadel.ch)? Do you already have an instance?
2. **Auth library on Next.js**: OK with Auth.js (NextAuth) as the OIDC client, or prefer raw `@zitadel` SDK / manual OIDC?
3. **Deployment**: Next.js on Vercel? FastAPI on Render/Railway/Fly (always-on, needed for cron) — or serverless (then archival must move to external cron)?
4. **Roles**: admin as a Zitadel role/grant (recommended) — confirm you're OK replacing the `ADMIN_EMAIL` check entirely.
5. **Schema**: single `reservations` table with `status` column (recommended) vs two tables mirroring the current design?
6. **Data migration**: does the live system have production data to migrate, or a clean start?
7. **Time slots**: keep as config in DB (`time_slots` table) or hardcoded Python constant like today?

## answers

3. nextjs on vercel and backend on cloud run
4. **roles** : admin_sekolah, do all admin stuff, and can booking , guru_biasa, do booking like normal, super_admin can do the same thing as admin_sekolah
5. design what is the best
6. have live data but dont want to do migrations yet
7. follow new-mockup as how the new logic works



1. Prevention (you never see a conflicting slot)
Overlap rule — overlaps() at client/js/app.js:40:
aStart < bEnd && bStart < aEnd   // half-open intervals
Two bookings that only touch at a boundary (09:00–10:15 then 10:15–11:00) are not conflicts.
Availability filter — getInterval() at app.js:48 runs this check against every confirmed reservation for the same venue+date. Any 15-min start time whose [start, start+duration) interval overlaps an existing booking is simply not offered on the reserve page — you can only see start times that fit. Blocks ending after 23:30 are also excluded.
"Mine" handling — if the only overlapping booking belongs to you, the start time is shown as "Your booking" (not selectable, distinctly badged on the schedule), rather than as unavailable.
Schedule page — buildDayLane() at app.js:60 walks the day from 07:30 and splits it into booked blocks + free windows using the same half-open logic, so free windows never include booked minutes.
2. Final check on submit (race protection)
handleReserveSubmit() at app.js:500 re-runs overlappingBookings() for every selected start time just before inserting — even though the UI already filtered, this catches a slot that got booked by someone else mid-session. If a conflict appears:
the error toast names the exact blocked ranges (09:00–10:00 is already booked…),
those selections are removed, the rest remain, and the user can resubmit.
3. Production (Neon/FastAPI) adds a third layer
The prototype only simulates the app-level checks. In the real system, the transition plan adds a database-level guarantee so two concurrent requests can never double-book:
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE reservations ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (venue_id WITH =, during WITH &&)
  WHERE (status = 'active');
Postgres atomically rejects the losing insert (error 23P01), which FastAPI translates into the same friendly "time just became unavailable" message. This is the industry-standard pattern (researched earlier) — the prototype's submit re-check mirrors what the API would do, with the DB constraint as the final backstop.