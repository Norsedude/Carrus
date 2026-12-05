# Carrus

**Find and reserve the car that fits your trip.** Carrus takes its name from the Latin word for a wagon or cart, the root of the English word “car.” The vehicle rental marketplace prototype lets you compare specific cars side by side and see a price breakdown before checkout. After booking, Trips and Inbox keep paperwork, pickup, messages, and return details together.

**San Jose State University · CMPE 131 Software Engineering I · Fall 2026**

Mateo Ortega · Sanjay Darshan Ramkumar · Ngoc Khanh Pham

**[Open Carrus on Vercel](https://carrus-mks.vercel.app/)**

[Run locally](#run-locally) · [Course deliverables](docs/course/README.md) · [Submission PDF](docs/course/carrus-repository-guide.pdf) · [Patch notes](CHANGELOG.md)

The hosted preview requires the shared site password before Carrus account sign-in. For independent evaluation, use the local setup below. Payments, external checkout, and generated Fleet pricing are simulated.

![Carrus home page with the location and date search over a coastal Mustang photograph](docs/screenshots/home-desktop.png)

| Inbox dashboard | Booking conversation |
| --- | --- |
| [![Inbox overview with conversation list, required actions, and updates](docs/screenshots/inbox-desktop.png)](docs/screenshots/inbox-desktop.png) | [![Booking conversation with suggested replies, booking details, and tasks](docs/screenshots/conversation-desktop.png)](docs/screenshots/conversation-desktop.png) |
| Review open tasks and recent conversations. | See the booking details, suggested replies, and next action. |

Dark-mode screenshots from the final build running locally with fixture data. The hosted preview requires a site password.

## Use Carrus

1. **Find a car.** Enter a city or airport, pickup and return dates, and search. Narrow by distance, price, make, model, vehicle type, fuel, or seats. Select up to three vehicles to compare and open a listing to see the car, availability, and terms.
2. **Reserve it.** Choose dates, review the complete quote, and check out as a guest or signed-in renter. Instant bookings and requests to book have different confirmation states. Use the local test cards below for demos.
3. **Prepare for pickup.** Open **Trips** for the reservation details, directions, itinerary planner, and cancellation terms. Follow the checklist for the rental agreement, driver documents, and condition photos when those steps are available. Guests can return to bookings from the same browser.
4. **Message your host.** Open **Inbox** or follow the booking's conversation link. Each Carrus partner reservation gets a thread, including before the first message. The dashboard shows open tasks and updates. A booking thread shows its own tasks, and any suggested first reply can be edited before sending. Current and past conversations remain accessible.
5. **Complete the rental.** Partners manage availability, pricing, reservations, readiness, and return inspections from their dashboard. Renters can review assessed return charges and submit eligible disputes. Admins review partner and listing applications and resolve disputes.

Use the header theme button to switch between light and dark. In **Account**, select System to follow your device, choose an accent, or manage your profile and saved searches.

## Run locally

Install Git, **Node.js 24** with npm, and Docker Desktop or a running Docker Engine. The first Supabase start downloads container images.

```bash
git clone https://github.com/Norsedude/Carrus.git
cd Carrus
npm ci
npm run db:start
```

Copy [`.env.example`](.env.example) to `.env.local` (`cp .env.example .env.local` on macOS/Linux, `Copy-Item .env.example .env.local` in PowerShell). Run `npx supabase status` and set these entries from the local stack:

| Setting | Local value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | API URL, normally `http://127.0.0.1:54321` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key, or anon key on older CLI versions |
| `SUPABASE_SECRET_KEY` | Secret key, or service-role key on older CLI versions |
| `APP_BASE_URL` | `http://localhost:3000` |
| `APP_ENV` | `development` |
| `TEST_DATABASE_ALLOWLIST` | `127.0.0.1,localhost` |

Keep the secret key server-side and `.env.local` out of Git. Keep the other sample defaults for the standard demo.

```bash
npm run seed:demo
npm run dev
```

Open [localhost:3000](http://localhost:3000) so the application and Auth callback use the same origin. Search **San Jose, CA** using the suggested dates. Open [Supabase Studio](http://127.0.0.1:54323) for local data and [Mailpit](http://127.0.0.1:54324) for verification or reset emails.

| Local fixture account | Role |
| --- | --- |
| `test.customer@carrus.test` | Renter |
| `test.customer2@carrus.test` | Second renter |
| `test.partner@carrus.test` | Partner who owns fixture listings |
| `test.partner2@carrus.test` | Partner without vehicles |
| `test.admin@carrus.test` | Administrator |

Fixture password: `Test#1234`. Demo card `4242 4242 4242 4242` approves, and `4000 0000 0000 0002` declines. Use a future expiry and demo CVC. These credentials are for local evaluation.

For loaded booking workflows, run `npm run seed:sanjay` and open Inbox or Trips as the fixture renter. Booking #1004 is active and #1008 is completed. `npm run seed:mateo` loads the written test plan inventory at SJC. Seed, reset, integration, and browser commands replace local test data. Use a disposable local database and run suites that reseed it one at a time.

## Architecture and integrations

```mermaid
flowchart LR
    B["Renter, partner, or admin browser"] --> A["Next.js on Vercel or localhost"]
    A --> S["Supabase Auth and Storage"]
    A --> D["Postgres with row-level security"]
    A --> E["Search adapters and optional partner feeds"]
    A --> G["Place, weather, route, and image services"]
    B --> M["Leaflet and OpenStreetMap tiles"]
```

**Stack.** Next.js 16 App Router and Turbopack, React 19, TypeScript, Tailwind CSS 4, Lucide icons, Zod validation, Supabase Auth/Postgres/Storage, and Leaflet maps. GitHub Actions runs CI, Vercel hosts the app, and Supabase CLI with Docker runs the local backend. Vitest handles unit and database integration tests. Playwright runs Chromium browser tests. Exact dependencies are locked in [package-lock.json](package-lock.json).

**How a booking works.** Next.js validates location and rental dates, queries enabled search adapters, and filters the returned inventory. A selected native listing produces a server-side quote. Checkout rechecks availability and uses Supabase database functions to manage booking state and occupancy. Supabase Auth sessions and row-level security limit records to the appropriate users. Booking actions also create task and notification data, and native reservation threads periodically refresh while open. Photos and documents use Supabase Storage, with private access for sensitive uploads.

| Connection | Purpose |
| --- | --- |
| Supabase Auth, Postgres, Storage | Sessions, profiles, roles, listings, bookings, messages, uploads, and authorization |
| Open-Meteo | Place suggestions and weather for trip planning |
| OSRM, OpenStreetMap, Leaflet | Driving route estimates, map tiles, and interactive maps |
| NHTSA vPIC and Wikimedia Commons | Optional Fleet model data and credited photos. Wikimedia also supplies selected stock images |
| Fontshare | Clash Display and Satoshi fonts |
| Configured partner feeds | Optional server-side inventory feeds through the documented adapter contract. External checkout remains simulated. See [feed configuration](docs/PARTNER_FEEDS.md) |

| Application endpoint | Purpose |
| --- | --- |
| `GET /api/search` | Validates location, dates, and filters and searches enabled sources |
| `GET /api/vehicles/{id}` | Returns a published vehicle listing |
| `GET /api/places?q=…` | Looks up place suggestions |
| `GET /api/directions?from=lat,lng&to=lat,lng` | Returns route distance, duration, path, and steps |
| `POST /api/link-preview` | Accepts a JSON URL and returns comparison metadata |

API routes return `{ data }` on success or `{ error }` on failure. Booking and account writes use server actions. See [system guide](docs/ARCHITECTURE.md) for role boundaries, source paths, and service fallbacks.

## Test and build

```bash
npm run lint
npm run typecheck
npm test
npm run test:integration
npx playwright install chromium
npm run test:e2e
npm run build
```

Run integration and browser tests with the local Supabase stack available. For the three opt-in Fleet cases, start the dev server with `PUBLIC_DEMO_LISTINGS=true`, then run `npx playwright test tests/e2e/carrus-fleet.spec.ts` with `PUBLIC_DEMO_E2E=1`. On PowerShell set each variable with `$env:NAME="value"` in the applicable terminal.

The final app at commit `f89ba7b` passed **181 unit, 95 integration, and 56 Chromium browser tests**, including Fleet. [Final test report](docs/FINAL_TEST_REPORT.md) · [Acceptance matrix](docs/TEST_MATRIX.md) · [Demo walkthrough](docs/course/DEMO.md)

| Location | Contents |
| --- | --- |
| [src/app](src/app) and [src/components](src/components) | Pages, route handlers, server actions, and UI |
| [src/server](src/server) and [src/lib](src/lib) | Domain services, adapters, validation, and shared code |
| [supabase/migrations](supabase/migrations) and [scripts](scripts) | Database setup, access policies, and local fixtures |
| [tests](tests) and [.github/workflows](.github/workflows) | Automated verification and CI |
| [docs/course](docs/course) | Submission PDF, original course artifacts, and demo guide |

[Deployment guide](docs/DEPLOYMENT.md) · [Engineering progress log](docs/PROGRESS.md) · [Design decisions](docs/DECISIONS.md)
