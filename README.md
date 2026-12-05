# Carrus

Latin for "cars." Carrus is a vehicle-rental locator platform that connects renters directly with rental partners based on location, budget, schedule, and vehicle fit — with transparent pricing and no hidden fees.

**Team:** Mateo Ortega, Sanjay Darshan Ramkumar, Ngoc Khanh Pham \
**Course:** CMPE 131 — Software Engineering I, Fall 2026, SJSU

## Problem

People need temporary access to vehicles when they are traveling or when their personal transportation options are unavailable. Finding the perfect rental car that fits their location, budget, schedule, and style can often feel convoluted and complicated; comparison tools like Priceline and Kayak may solve for price, but not for hidden fees, vehicle mismatch, or booking transparency

## Docs

- [Patch notes](CHANGELOG.md) - plain-language changes, release requirements, and fixes

- `docs/user-stories.md` — customer and partner user stories
- `docs/PROGRESS.md` — what is built, what is mocked, what is next (start here to resume work)
- `docs/DECISIONS.md` — decisions made and proposed defaults awaiting approval
- `docs/OPEN_QUESTIONS.md` — questions for the team
- `docs/TEST_MATRIX.md` — acceptance test IDs and their current status
- `docs/DEPLOYMENT.md` — private hosted deployment and automatic updates from `main`

## Tech stack

- Next.js 16 (App Router, React 19, TypeScript, Tailwind CSS 4)
- Supabase: Auth, Postgres with row-level security, run **locally** in Docker through the Supabase CLI
- Zod (validation), Vitest (unit and integration tests), Playwright (browser tests)

Local development uses Supabase in Docker. Hosted preview setup and release checks are documented in `docs/DEPLOYMENT.md`. Payments are simulated; no money moves.

## Run it locally

Prerequisites: Git, Node.js 24 (20.19+ should work), and Docker Desktop running.

```bash
npm ci
npm run db:start          # starts local Supabase in Docker; first run downloads images
cp .env.example .env.local
npx supabase status       # copy the Publishable and Secret keys into .env.local
npm run seed:demo         # six photographed demo vehicles and test accounts
npm run dev               # http://localhost:3000
```

Use `http://localhost:3000` (not `127.0.0.1`) so sign-in cookies and emailed links line up.
Never commit `.env.local`, and never overwrite an existing one without checking it first.

Local tools while Supabase is running:

- Database browser (Supabase Studio): http://127.0.0.1:54323
- Caught emails, such as password-reset links (Mailpit): http://127.0.0.1:54324

### Fixture accounts (local only)

All use the password `Test#1234`, which is public demo data from the test plan and must never be used anywhere real.

| Email | Role |
|---|---|
| `test.customer@carrus.test` | Customer (CUSTOMER-01) |
| `test.customer2@carrus.test` | Customer (CUSTOMER-02) |
| `test.partner@carrus.test` | Verified partner, owns the fixture vehicles (PARTNER-01) |
| `test.partner2@carrus.test` | Verified partner with no vehicles (PARTNER-02) |
| `test.admin@carrus.test` | Administrator |

With the demo seed, search **San Jose, CA** with the default dates. With `npm run seed:mateo` (the test-plan fixtures), search **SJC**, pickup **Dec 10 2026 10:00**, return **Dec 13 2026 10:00**.
Demo payment cards: `4242 4242 4242 4242` approves, `4000 0000 0000 0002` declines.

## Where data lives

Local development gives each person a separate database on their computer, inside Docker. Hosted deployments use the Supabase project configured for that environment.

- **Accounts:** Supabase Auth stores the email and a hashed password. The app never handles passwords itself.
- **Profiles and roles:** `profiles` and `user_roles` tables. Roles (customer, partner, admin) come only from `user_roles`.
- **App data:** vehicles, photos, availability, quotes, bookings and payments are tables in the same local Postgres database, each protected by row-level security.
- **Payments:** simulated. Only the demo card numbers are accepted and card details are never saved.
- **Resetting:** data survives restarting Docker, but every seed command and the integration and browser tests wipe and reload it.

## How to test

### By hand

For the new external demo checkout, follow [docs/PARTNER_FEEDS.md](docs/PARTNER_FEEDS.md#test-the-external-demo-checkout-locally). It uses fictional source listings and never makes a provider reservation.

1. Start everything as described in "Run it locally" and open http://localhost:3000.
2. Sign in as `test.customer@carrus.test`, search **San Jose, CA**, add up to three vehicles to Compare, pick one, and check out with `4242 4242 4242 4242` (any future expiry, any CVC). The booking appears under **Trips**.
3. Try `4000 0000 0000 0002` to see a declined payment: no reservation is created.
4. Sign in as `test.partner@carrus.test` to see the same booking under the partner dashboard, and to add or edit a listing.
5. Sign in as `test.admin@carrus.test` to approve the new listing or a Join the Fleet application.
6. Pickup condition check (TC-PC01 to TC-PC04): run `npm run seed:sanjay`. As `test.partner@carrus.test`, open reservation #1001 from the partner dashboard, click **Prepare vehicle**, tick both boxes and click **Confirm ready**. As `test.customer@carrus.test`, open **Trips**, then #1002, click **Start condition check**, choose the three values, add a JPG or PNG for each photo, tick the confirmation and click **Submit**.
7. Return inspection and fees (TC-RA01 to TC-RA04): after `npm run seed:sanjay`, as `test.partner@carrus.test` open active reservation #1004 or #1005, click **Start return inspection**, choose the three values (for TC-RA02: None, 1/2, Dirty), add a photo for each category and click **Submit return inspection**. The reservation shows Completed with any fees; as `test.customer@carrus.test` the trip shows the same fees and both sets of photos.
8. Disputes (TC-DS01 to TC-DS04): after `npm run seed:sanjay`, as `test.customer@carrus.test` open **Trips**, then #1008, click **Dispute a charge**, choose **Cleaning fee $50.00**, type a reason and click **Submit** (#1011 shows the button disabled: the 7-day window has ended). As `test.admin@carrus.test` open **Administration**, then **Open disputes**, then #D-2001, compare the pickup and return photos, choose **Reverse charge**, type a reason and click **Confirm**.
9. Inbox conversations: open **Inbox** to see conversations for current and past reservations, including bookings with no messages yet. Open a conversation to message your host, or use **Open conversation** on a trip. Use **Past trips** and **Load older messages** for history. For a two-person test: as `test.customer@carrus.test` open **Trips**, then #1004, and send a message under **Chat with …**. As `test.partner@carrus.test` open the inbox notice (or reservation #1004) and reply; the customer sees the reply within 15 seconds.

To follow the written test cases (TC-S01, TC-B01 and so on) exactly, load their data first with `npm run seed:mateo`, then search **SJC**, Dec 10 2026 10:00 to Dec 13 2026 10:00.

### Automated

```bash
npm test                  # logic tests, no database needed
npm run test:integration  # 24 database tests; needs local Supabase running
npx playwright install chromium   # first time only
npm run test:e2e          # 13 browser tests
```

The integration and browser tests load the `seed:mateo` data. Run `npm run seed:demo` afterwards to get the photographed listings back.
`docs/TEST_MATRIX.md` lists every test case ID, whether it passes, and which features are not built yet.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Develop, build, serve |
| `npm run lint` / `typecheck` | ESLint, TypeScript |
| `npm test` | Unit tests (no database needed) |
| `npm run test:integration` | Database tests against local Supabase. **Resets fixture data.** |
| `npm run test:e2e` | Browser tests (starts or reuses the dev server). **Resets fixture data.** First time: `npx playwright install chromium` |
| `npm run db:start` / `db:stop` | Start or stop local Supabase |
| `npm run db:reset` | Recreate the local database from `supabase/migrations` |
| `npm run db:migrate` | Apply new migrations to the local database |
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` after a schema change |
| `npm run seed:demo` | Reset, then seed six photographed showcase vehicles in San Jose, available for a year |
| `npm run seed:mateo` | Reset, then seed four SJC vehicles. Add `-- --with-reservation` for RES-TEST-001 |
| `npm run seed:sanjay` | Reset, then seed seven San Jose vehicles (January 2027 dates) and reservations #1001–#1003 for the pickup condition check (TC-PC), active #1004–#1007 for the return inspection (TC-RA) and completed #1008–#1011 for disputes (TC-DS) |
| `npm run test:reset` | Remove all app data and fixture accounts |

Seed and reset commands refuse to run unless the Supabase host is in `TEST_DATABASE_ALLOWLIST` and `APP_ENV` is `development` or `test`.

## Project layout

- `src/app` — pages, server actions and the auth callback route
- `src/components` — shared UI
- `src/server` — pricing, search (validator, provider gateway, filters), booking and simulated payment services
- `src/lib` — environment validation, auth session helpers, Supabase clients, time and money helpers
- `supabase/migrations` — schema, row-level security and booking functions
- `scripts/seed.ts` — fixture profiles
- `tests/unit`, `tests/integration`, `tests/e2e`
