# Carrus progress log

Compact state for resuming work. Update it whenever something lands.
Source brief: `CARRUS_HANDOFF.md` (supplied by Mateo in chat on 2026-11-14; not yet saved in the repo, see OPEN_QUESTIONS Q-11).

## Status as of 2026-12-05

### Final version: support-ticket deletion and presentation sweep (2026-12-05)

- Admins can permanently delete a support request from Admin → Support (D-061). The disclosure form needs a ticked confirmation box and accepts an optional reason. `admin_delete_support_request` (migration `20261207000001`) is `security definer`, checks `private.require_admin()`, deletes the row, and writes `support.deleted` with only `Ticket #N[: reason]`; the message, name and email are not copied. Execute is revoked from `public`/`anon`; customers and partners are refused inside the function. The audit page intro now lists deletions.
- New `tests/integration/support.test.ts` (4 cases): admin delete and audit content, deleting without a reason and a missing ticket, refusal for customer/partner/visitor plus no direct table delete, and status changes alongside deletion.
- Content sweep: profanity/slang, placeholder, TODO and debug-output searches over all tracked files; manual review of demo/seed copy, README, and all 26 gallery images; text extraction of the live home, Join the Fleet, demo, sign-in and sign-up pages through the site gate. No offensive or unprofessional wording was found in code or site copy. The one launch TODO (fictional support phone) became an explanatory comment.
- Owner direction: keep users' hosted listings and bookings unchanged; gallery images showing them were not edited or removed. Inappropriate or test support tickets on the hosted site can now be removed with the new admin tool.
- Working copy: restored ten tracked files that iCloud had replaced with `name 2.ext` duplicates (identical apart from CRLF line endings), removed 55 empty build-output folders from the repository root and three ignored `.next-old-*` backups.
- Local validation: lint, TypeScript, 181 unit tests; the migration applied to the local stack. Integration tests run in CI so the local database is not reset.

### Deployed-site gallery refresh (2026-12-05)

- Replaced the local screenshot gallery with 26 actual browser captures from `https://carrus-mks.vercel.app/`, using the owner-provided signed-in admin session. README screenshots now show hosted vehicle photographs, booking data, and populated administrative queues.
- All remaining gallery PNGs are live captures. Seven unsupported local-only assets were removed, and the gallery documents the Customer/Admin role boundary and conditional routes. No partner role was granted to the account for the capture.
- Accounts were filtered to `carrus.demo`, partners to pending applications, and support to Answered; private contacts and inappropriate user ticket text are excluded. Images only received browser-chrome/dialog cropping and size reduction.
- Live browsing verified search, comparisons, listing details, quote review, checkout rendering, existing trip/confirmation, Inbox/conversation, account, onboarding, recovery request, all admin sections, and dispute review. The shared return calendar opened and displayed the selected trip. No production bookings, payments, messages, approvals, or dispute decisions were submitted; review generated one expiring quote.
- Visual review, local documentation links, and `git diff --check` passed. This is an image/documentation update; runtime source and migrations are unchanged.

### Final Carrus release (2026-12-05)

- User designated this as the final build. Release includes the shared search calendar, finalized README and course package, 32 refreshed interface images, gallery coverage notes, and capture scripts.
- All documentation image links were checked, image contact-sheet inspection completed, and `git diff --check` passed. Full release checks and deployment evidence are tracked in [FINAL_RELEASE.md](FINAL_RELEASE.md).
- No new migrations or configuration changes. Original course artifacts remain historical deliverables. Conditional pickup, return, dispute, external-provider, and recovery-session screenshots remain documented coverage gaps; local data was not reset to manufacture those states.
- Released through [PR #9](https://github.com/Norsedude/Carrus/pull/9) as `0172d803831a3406bcd295ee43773ff76a724a2e`, December 5 at 2:48 p.m. Pacific, after CI, 95 integration tests, and preview deployment passed. Vercel production and Supabase integration succeeded, confirmed at 2:49 p.m. Pacific. Four calendar browser tests also passed locally. The hosted site-password gate responds; signed-in hosted feature checks remain pending.

### Search calendar final build (2026-12-05)

- Home and results search share a two-step calendar. Pickup and return save together, with a next-day suggestion if the last return would be at or before pickup. Return displays pickup and shades the current draft trip across months.
- The time control supports quarter-hour choices and exact minutes. Native date and time inputs keep search usable without JavaScript. Results preserve active filters when resubmitted, and server validation remains in effect.
- The README, demo walkthrough, dark-mode screenshots, and submission guide reflect the final flow. See the [patch notes](../CHANGELOG.md) and [final test report](FINAL_TEST_REPORT.md). No database or environment changes.

### Final course project documentation (2026-12-05)

- The README covers the final app, how to use it, local setup, architecture, and validation. The course index maps the syllabus deliverables to original artifacts and the final product package.
- The submission PDF contains the repository link, tools, locked library inventory, and build and test steps. The final test report records 332 passing tests at app commit f89ba7b.
- The gallery currently shows the final app running locally in dark mode with fixture data. The hosted preview is gated.

### Light-mode visibility and theme-toggle fixes (2026-12-05)

- Developed and tested on `feat/light-mode-contrast` before release. Shared light-theme tokens now use softer surfaces, stronger text and field boundaries, richer accent presets and primary actions, subtle card depth, and more vivid marketing photos. Dark-theme palette values are preserved.
- Reproduced the apparent missed toggle: the header cycled through System, and a cookie-triggered server render could replace the resolved System theme with the server's light fallback. Local component state could also disagree with account preference previews.
- The header now switches the visible light/dark mode directly and subscribes to the root theme attributes. System remains in account settings and is resolved again after server updates and device changes. Pending saves prevent overlapping changes; failures restore the previous preference with feedback.
- Validation: lint, TypeScript, production build and 181 unit tests passed. Four new Playwright scenarios passed three consecutive runs (12 checks), covering both device color schemes, repeated toggles, cookie persistence, navigation/reload, delayed/failed saves, and saving System through the account form. Three existing FAQ browser scenarios and manual desktop/mobile light/dark previews also passed during this change.
- Measured light-theme token contrast across all five accents: primary button labels at least 6.17:1, accent text on its soft background at least 4.66:1, muted text on the page 4.55:1, and field boundaries 3.64:1. These checks do not constitute a full accessibility audit.
- User-facing changes and smoke checks are in [the patch notes](../CHANGELOG.md#2026-12-05--clearer-light-mode-and-reliable-theme-switching). No new migrations or environment variables.
- Release record: [PR #8](https://github.com/Norsedude/Carrus/pull/8) merged as `f411be9c0c94122229a7d30fb1a804f9e3ca7450` on December 5 at 2:28 a.m. Pacific after GitHub CI, integration tests, and the Vercel preview passed. The [production app deployment](https://vercel.com/mateo-854e/carrus/3RoRoqGr8MyjjRv2Gf11yJF7z7bD) and Supabase production integration both reported success, confirmed at 2:29 a.m. Pacific. No migrations were added. Hosted feature smoke testing behind the private-site gate remains pending; the functional checks above were run on localhost.

### Homepage FAQ review and release (2026-12-05)

- Beepmay's PR #7 adds a native details/summary FAQ section to the homepage, with nine answers and a direct `/#faq` anchor.
- Reviewed against current `main` and the implemented booking, document, cancellation and return-fee behavior. Corrected the guest-account requirement, missing document requirements, late-cancellation information and cleaning baseline; replaced unconfirmed policy claims with accurate prototype descriptions.
- Local validation: 181 unit tests; desktop mouse/keyboard, mobile and JavaScript-disabled FAQ browser tests; lint, TypeScript and production build passed. GitHub CI and integration checks gate the merge.
- User-facing notes are in [the patch notes](../CHANGELOG.md#2026-12-05--homepage-faq). This patch requires no new migrations or environment variables.

### Inbox release to main (2026-12-05)

- User-facing changes and rollout requirements are in [the patch notes](../CHANGELOG.md#2026-12-05--inbox-dashboard-and-booking-conversations).
- Release scope: Sanjay's PR #6 plus the standalone Inbox dashboard, booking-specific tasks and updates, booking summaries, suggested first replies, profile identities, saved resizable panes, and chat fixes.
- Validated locally: 178 unit tests, 12 browser scenarios, lint, TypeScript, and production build. The latest PR commit must also pass GitHub CI and integration checks before merge.
- Deployment needs both booking-message migrations. No new environment variables, reseeding, or database reset are required. Use the [release checklist](DEPLOYMENT.md#release-checklist) to verify app and database deployments independently.

### Standalone conversation inbox (2026-12-04)

- Dashboard overview summarizes conversations, required steps and updates. Conversation pages load only that booking's tasks and notifications, with clear Do next / Waiting / Complete states, a booking summary, and editable, state-aware opening replies for both parties. Suggested replies are not sent until the user sends them.
- Desktop column widths and the tasks/updates split support dragging and keyboard adjustment, persist locally and can be reset. The composer is vertically resizable; saved sizes are constrained to keep chat usable on smaller screens.

- Compact conversation rows show the other person's profile name and uploaded avatar (initials when absent), one message preview and unread count. Conversation headers use the same identity; the full-width workspace keeps tasks and updates in separate right-hand panes, with a conversation sidebar and back navigation. Mobile uses section tabs and preserves message drafts.

- Inbox now leads with a paginated conversation list, current/past trip filters, latest-message previews and unread counts. A reservation appears immediately after booking, before the first message.
- `/inbox/[id]` owns the conversation; trip cards, trip/confirmation pages and host reservation pages link to it. Existing and new message notifications open that page.
- Past reservation history remains readable after sending closes. Older messages can be expanded beyond the old 500-message cutoff and the API's 1,000-row response cap.
- Both booking parties and signed guest browsers retain access; unrelated users cannot open or list the conversation. Opening a conversation acknowledges notifications through the latest loaded message, leaving later arrivals unread.
- Migration `20261206000002_conversation_inbox.sql` adds the RLS-preserving conversation view and serializes sends so concurrent requests obey the flood guard. IME composition no longer submits unfinished messages.
- Local validation: 178 unit tests, four conversation browser tests, three dashboard/resizing browser tests and five existing trip/inbox browser regressions pass, along with lint, TypeScript and production build. Browser coverage includes booking-to-inbox creation, two-way messaging, unread state, history, permissions, guests and mobile keyboard behavior.

### Customer and host chat (2026-12-02, branch `feat/booking-chat`)

Migration `20261206000001_booking_messages.sql`.

- **Chat (D-059, D-060):** one conversation per reservation between the customer and its host (an individual owner or a fleet company). Shown on the customer's trip page and confirmation page (works for guests) and on the partner's reservation page. Own messages on the right; Enter sends, Shift+Enter adds a line; the page checks for new messages every 15 seconds while it is open.
- **Notifications:** each message puts a notice in the other side's inbox, linked to the conversation (`#messages`).
- **Rules:** open for requests, upcoming and active trips, and for 30 days after the return; closed for cancelled, declined, expired and failed reservations. 1–2,000 characters; at most 20 messages per person per reservation in 10 minutes.
- **Database function** `send_booking_message` (server only) works out whether the sender is the customer or the host and refuses anyone else; customers, the host and admins can read the conversation; nobody can write rows directly.
- **Checks:** typecheck, lint, 172 unit tests and production build pass (after rebasing on the booking-dates work); all migrations applied in order in an in-memory Postgres with 19 chat checks (and the F7/F8 checks still pass); integration tests in `tests/integration/booking-chat.test.ts` run in GitHub Actions.
### Booking dates, fuel type and result cards (2026-12-02, branch `feature/booking-dates-fuel-type`)

Migration `20261205000001_vehicle_fuel_type.sql`.

- **Pick dates on the calendar:** on a car's page, tap a pickup day then a return day; the page reloads with those dates (keeping the times of day), re-prices and re-checks availability. Ranges that cross booked or unoffered days, or longer than 30 days, are refused with a message; a pickup earlier today than possible moves to the next full hour. Arrows page through months (`?cal=YYYY-MM`, up to a year ahead). The date fields beside it follow along.
- **Calendar on checkout (Carrus Fleet and other external sources):** a "Trip dates" calendar (every future day open) on `/external/checkout/new` and on a signed-in order page. New dates re-quote through `/external/checkout/new` (a fresh order when signed in); month paging on an order page stays on that order. An expired order offers "Get a fresh price for these dates" instead of a dead end, and "Back to search" returns to the same search.
- **Calendar on review and checkout (Carrus cars):** `/booking/<quote>` and `/checkout/<quote>` show a "Trip dates" calendar with the car's real availability (shared loader `server/vehicles/availability.ts`). New days go through `/booking/new` (a page, so client navigation follows its redirect), which prices a fresh quote for the same car (no booking, no hold) and returns to the same step; problems land on the listing page with its notices. The checkout form is keyed by quote so a new quote gets its own payment idempotency key.
- **Admin fuel type:** the pending-listing review card and the listings table show each car's fuel type, and the listings page has a fuel filter with counts (`?fuel=electric`). Admin demo review data sets fuel types too.
- **Carrus Fleet browser tests:** `tests/e2e/carrus-fleet.spec.ts` runs only against a server started with `PUBLIC_DEMO_LISTINGS=true` (`PUBLIC_DEMO_E2E=1 npx playwright test tests/e2e/carrus-fleet.spec.ts`); covers card to checkout, calendar date changes (guest and signed in), booking, and the old demo page redirect.
- **Fuel type (gas, hybrid, electric):** new `vehicles.fuel_type` column (default gas; existing rows inferred from make, model and transmission). Hosts pick it as picture tiles in the listing editor (shown in the live preview). Renters see a badge on result cards, the listing header, "At a glance", trip summaries and compare, and an illustrated fuel-type card before booking (listing sidebar, review page, external checkout). Search has a "Fuel type" filter (`?fuel=electric&fuel=hybrid`). Demo and partner-feed listings infer it (feeds may send `fuelType`). The trip planner uses it (EV charging; hybrids about 40% more mpg).
- **Result cards:** one "Reserve" button on every result. The whole card is a link to the same place: a Carrus car's page, or straight to checkout for Carrus Fleet, demo and partner-feed offers (`/external/checkout/new`, which now starts the order directly for signed-in users). Compare uses the same links and labels. Carrus Fleet cars no longer have a separate demo listing page (`/demo-source/PUB-*` redirects to checkout or a search for that model) and are not labeled "Demo"; the fictional `demo-external` source still is.
- **Required fields:** a red asterisk marks required fields (shared `Field`, selects, search bar, checkout, sign-up, listing editor, fleet application, support), with a "Fields marked * are required" note.
- **Fixes:** compare labeled Carrus Fleet cars "Demo" and named their provider "Carrus demo listings (open data)", and its tray still said "View details"; re-quoting an "any distance" order sent radius 12500, which fails validation (now `radiusParam`); the milestone-b browser test hit ambiguous "Upload" and "Cover photo" matches after the documents section was added.
- **Deploy:** the `fuel_type` migration must be live on the hosted database when this code deploys (vehicle pages and search select the column). With the Supabase GitHub integration it applies on merge to `main`; confirm in Supabase that `20261205000001_vehicle_fuel_type` ran, or run that file in the SQL editor. No Vercel changes are needed.

Last full check run (2026-12-03): lint, typecheck, production build, 167 unit, 86 integration, 39 browser tests (normal mode) and 3 Carrus Fleet browser tests (demo mode), all passed.

## Status as of 2026-11-30

### Admin oversight and partner tools (2026-11-30)

Migrations `20261204000001_admin_oversight.sql`, `20261204000002_vehicle_documents.sql`.
- **Admin area (HLR-A-01 to A-03, D-057, D-058):** section tabs on every admin page, full screen width. Overview (stat tiles, both review queues, recent activity), Disputes (reasons shown; review page fixed so the trip card no longer overflows), Partners (suspend or reinstate), Listings (pause, republish, archive), Reservations (every booking, detail page with payments and an admin cancel with full refund), Accounts (suspend or reactivate, grant or remove the admin role; never your own), Support (open, answered, closed), Reports (booking value, fees, refunds, per-partner payouts, CSV download), Audit log (filter and pages). Every change goes through an admin-checked database function that writes the audit log and notifies the person affected. A suspended account is signed out on its next request and banned from signing in.
- **Demo review data:** Administration → Generate demo data adds fictional `review.*@carrus.demo` people: 6 partner applications, 4 verified hosts with 9 listings to review, and 7 disputes filed through `file_dispute` on trips returned 1–6 days ago. Remove demo data deletes them again. Only where demo accounts are on.
- **Partners:** "List your car" opens the dashboard for verified partners. Dashboard: tasks that need attention, fleet cards with Edit, View listing and Share, a two-week pickup and return schedule, reservations split upcoming and past, first-listing steps, and a partner handbook (fees, checks, disputes, cancellations, support). The listing editor puts photos and documents (registration, insurance; private bucket, admins see them) first and shows a live preview of the public page at the bottom. Owners see their own listing with an owner panel instead of checkout. Listing review outcomes now reach the partner's inbox with the reason.
- **Checks:** typecheck, lint, 145 unit tests and production build pass; all 16 migrations applied in order in an in-memory Postgres with 27 checks of the admin functions. Signed-in pages were not checked in a browser (no local Supabase running).

### F8 disputes (2026-11-30, branch `feat/f8-disputes`)

Migration `20261203000001_disputes.sql`.

- **Filing (D-054, D-055):** on a completed trip with return fees the customer clicks **Dispute a charge** (`/bookings/[id]/dispute`, works for signed-in customers and guests), picks one fee and gives a reason of at least 10 characters. Allowed within 7 days of the return; after that the button is disabled with "The 7-day dispute window has ended". The fee goes On hold, the trip shows **Under review**, and every administrator gets an inbox notice. References are #D-2001, #D-2002, … (one more than the highest).
- **Resolving (D-056):** Administration → **Open disputes** (`/admin/disputes`) lists open and recent decisions. The review page shows the claim, both inspection records with photos and the fees; the admin picks **Reverse charge** (simulated refund) or **Keep charge**, with a reason of at least 10 characters. The decision, reason, admin and time are stored on the dispute and in the audit log; customer and partner are notified. "Total charged" excludes reversed and on-hold fees (e.g. $446.40 to $396.40).
- **Database functions:** `file_dispute` (server only, checks the customer, window, reason and that the fee was not disputed before) and `resolve_dispute` (signed-in admin only). Both in one transaction with the fee status change.
- **Seed:** `seed:sanjay` adds #1008–#1011 (completed, Fuel 1/2 and Dirty at return, $446.40 charged), #D-2001 under review on #1010, and #1011 returned 8 days ago.
- **Checks:** typecheck, lint, 140 unit tests and production build pass; all 13 migrations applied in order in an in-memory Postgres with 29 checks of the dispute functions and row-level security; integration tests TC-DS01–04 run in GitHub Actions.

### F7 return inspection and fees (2026-11-29, branch `feat/f7-return-inspection`)

Migration `20261201000001_return_inspection.sql`.

- **Return inspection:** on an active reservation the partner clicks **Start return inspection** (`/partner/reservations/[id]/return`), records exterior damage, fuel level and cleanliness with one photo per category (same rules as the pickup check), and sees a live fee preview. The customer's pickup record is shown beside it.
- **Fees (D-050 to D-052):** fuel $20 per quarter tank below the pickup level; cleaning $50 only if returned Dirty and not already Dirty at pickup (Light dirt is normal wear). Damage is flagged as a change but not priced. Each fee is a `booking_charges` row with its reason and a status (`charged`, `on_hold`, `reversed`) ready for disputes (F8). Charged as a simulated payment row.
- **After the return:** the reservation becomes Completed with `returned_at`; occupancy is released; the customer gets a notification listing fees and changes. Trip page, confirmation page and partner reservation page show "Completed" or "Completed, fees applied", the changes since pickup, each fee with its reason, and the total charged.
- **Database function** `record_return_inspection` (server only) checks the verified owning partner, the active state, the pickup record and every photo in one transaction.
- **Seed:** `seed:sanjay` now adds #1004–#1007 as active reservations with a pickup record (None / Full / Clean) and photos.
- **Checks:** typecheck, lint, 128 unit tests and production build pass (after rebasing on part 4); all migrations applied in order in an in-memory Postgres with 23 checks of the new function and row-level security; integration tests TC-RA01–04 run in GitHub Actions.

### Milestone C, part 4: search, checkout and completing a reservation (2026-11-29, `main`)

Migration `20261130000002_order_documents.sql`.

- **Filters:** apply automatically (choices at once, sliders and typing after a short pause; no Apply button), radius presets 5 to 500 mi (validator now allows 1 to 500), "Specific vehicle" starts collapsed. The panel is no longer remounted on every filter change, so typing keeps focus.
- **Listings:** every card says who lists the car ("Listed by … · Rental company / Individual host / Carrus Fleet, verified"). Carrus Fleet cards drop the Demo badge and say Reserve.
- **Bigger Carrus Fleet catalog:** 81 models (15 sedans, 25 SUVs, 13 luxury, 12 trucks, 8 sports, 5 minivans, 3 vans), names checked against NHTSA vPIC for 2024, current-generation photos from Wikimedia Commons (license re-checked at runtime, one request per 50 titles).
- **Checkout:** signed-in renters get name and phone filled in from the account (and a changed phone is saved back). Card on file shown under Account → Payment.
- **Completing a reservation (D-046):** checkout takes no uploads. After booking, the reservation shows as incomplete ("Finish your reservation") on the confirmation and trip pages, trip cards ("Documents needed") and the inbox until the driver's license and proof of insurance are on file; then "Reservation complete". Accounts upload once (saved to the profile, so later bookings are complete right away); a guest's files belong to that reservation only (D-047). The pickup check stays blocked without them.
- **Guests:** Trips lists the reservations made in this browser; the Inbox link is always in the header and menu.
- **Weather (D-048):** each day of the trip on search results and trip pages, from Open-Meteo (forecast up to 16 days; otherwise last year's weather on the same dates, marked "typical").

Last full check run (2026-11-29, part 4): lint, typecheck, production build, 117 unit, 62 integration, 32 browser tests, all passed.

### Milestone C, part 3: trips, directions and driver documents (2026-11-29, `main`)

Migration `20261130000001_driver_documents.sql`.

- **Trips tab:** native and Carrus Fleet reservations in one card grid (photo, status, countdown, pickup and return, pickup place, price, open to-dos) with Details and Directions buttons.
- **Reservation page for Carrus Fleet cars:** the external checkout lands on a full page (car, booking details, documents, pickup and return with instructions, steps at pickup, price and card, trip messages); checkout uses the card on file (D-045). Searching at an airport puts the cars at its rental car center (e.g. "SJC Rental Car Center").
- **Directions on the pickup map (D-044):** one click routes from the renter's location (or a typed place) and draws the road route, drive time, distance, a leave-by time and turn-by-turn steps; also on native trip pages. Trip cards open the page at #directions and start routing.
- **Driver documents on the profile (D-043):** required section on Account; counts for every booking and is visible to hosts; inbox task until done; the pickup check is blocked without them.
- **Inbox:** confirmation and document reminders for every reservation, including Carrus Fleet ones and guests'; a "Messages about this trip" card on trip pages.
- **Dark mode:** photo captions used `text-white`, which the theme maps to the card color (dark in dark mode); now `text-snow`.

Last full check run (2026-11-29, part 3): lint, typecheck, production build, 112 unit, 60 integration, 31 browser tests, all passed.

## Status as of 2026-11-28

### Milestone C, part 2: pickup preparation (2026-11-28, branch `feat/milestone-c`)

Migration `20261129000001_pickup_prep.sql`.

- **Demo card on file (D-040):** checkout offers "Demo Visa •••• 4242" preselected for every account and guest; "Use a different test card" keeps the decline and slow-approval cards.
- **Post-booking trip page:** checkout lands on a page with the car, the host (verified badge, since, cars listed, photo), pickup and return place with map, directions link and the host's pickup instructions (new listing field), a "Get ready" checklist, what to do at pickup and at return, and cancellation terms. Also shown on `/trips/[id]`.
- **Paperwork (D-041):** renters sign a typed-name rental agreement and upload a driver's license and proof of insurance (photo or PDF, content-checked, private `renter-documents` bucket, 10-minute signed links). The host sees status and files on the reservation page and gets inbox messages.
- **Inbox for everyone (D-042):** `/inbox` lists to-dos (sign, upload, pickup photos; for hosts: respond, prepare car with paperwork status) and messages. Guests get an inbox for bookings made in their browser (signed cookie) and a header bell; notifications are linked to bookings so guests only see their own. Guests can also take the pickup photos.

Last full check run (2026-11-28, part 2): lint, typecheck, 105 unit, 56 integration, 28 browser tests, all passed.

### Milestone C, part 1 (2026-11-28, branch `feat/milestone-c`)

Migration `20261128000001_cancellation_and_avatars.sql`.

- **Cancellation and refunds (D-034):** customers (signed in or guest) cancel from the trip or confirmation page; partners cancel from the reservation page with a required reason. A preview shows the refund before confirming. Free 24 h or more before pickup; inside 24 h one day's rate is kept; pending requests are withdrawn free; host or admin cancellations refund in full. `cancel_booking` frees the car, writes a refund payment row, an audit event and notifications in one transaction.
- **Trips page:** card grid with photos, countdown and status, a map of upcoming pickups (Leaflet + OpenStreetMap tiles), and separate past/cancelled and demo sections.
- **Trip planner and cost calculator:** on each upcoming trip and on vehicle pages. Add stops (place search), see the route on a map, miles, drive time, gas or EV charging cost (home or fast charging) and the trip total. Prices come from a built-in table of approximate mid-2026 averages for 24 US metros (D-036), editable by the user, and are labeled as estimates. Stops are saved in the browser.
- **Search anywhere in the US:** about 30 built-in places plus the free Open-Meteo geocoder for any other US city (D-035). Native Carrus cars are only at SJC; with `PUBLIC_DEMO_LISTINGS=true`, each area shows its own subset of demo cars with prices scaled by a regional price index.
- **Demo accounts (`/demo`, D-037):** one-click sign-in as a demo partner (verified, three listed cars) or demo customer. Password is derived from the server secret and shown on the page. On by default outside production; set `DEMO_ACCOUNTS=true` in Vercel to enable it live.
- **Profile photos (D-039):** every user can upload a JPG/PNG/WebP photo (2 MB, checked by content, downscaled in the browser) to the public `avatars` bucket; shown in the header and on Account.
- **Wider search page:** up to 2400 px wide, cards in an auto-filling grid (1 to 3 columns) whose layout adapts to each card's width.
- **Join the Fleet landing page:** new hero with random listing photos, benefits, illustrated onboarding steps, a "Cars on Carrus" gallery and **sample** reviews that are clearly labeled as demo content (D-038).

Last full check run (2026-11-28): lint clean, typecheck clean, 100 unit tests, 51 integration tests, 25 browser tests (local Supabase), production build, responsive audit at 6 screen sizes (320 to 2560 px). All passed.

## Earlier status (2026-11-27)

### Milestone B complete (2026-11-27)

Migration `20261127000001_milestone_b.sql`. All features run against the database and are covered by executed tests.

- **Listing photos:** partners upload up to 8 JPG/PNG/WebP photos per listing on the edit page, choose the cover photo and remove photos. Files are checked by content (not name), limited to 10,000,000 bytes, downscaled in the browser and sent one per request (Vercel's 4.5 MB request cap), stored in the public `vehicle-photos` bucket. Vehicle pages show a photo gallery.
- **Availability:** listings can have up to 12 availability windows. Vehicle pages show a two-month calendar (available / booked / not offered, plus "your trip") from `vehicle_busy_periods`, which exposes busy times only, never customer details.
- **Request to book:** a listing's booking mode can be "Request to book". Checkout then creates a `pending_partner` reservation that holds the car for 24 hours; the partner approves or declines (optional reason) from the reservation page or the dashboard alert. Decline or no answer frees the car and refunds the simulated payment (`respond_to_booking`, `expire_pending_requests`, swept lazily on page loads).
- **Notifications outbox + Inbox:** booking confirmed / requested / approved / declined / expired and partner "new booking/request" messages are written in the same transaction as the booking change. Header bell with unread count, `/inbox`, mark all read. `email_status` is the outbox state; no email provider is wired yet.
- **Saved searches:** "Save search" on results (signed in), list and delete under Account, private by RLS, 20 per user.
- **Rate limiting:** Postgres fixed-window limiter (`hit_rate_limit`) on sign-in, sign-up, password reset, guest checkout, link import, saving searches and the JSON API. On in production (or `RATE_LIMIT_ENABLED=true`); off in local dev and tests.
- **JSON API:** `GET /api/search`, `GET /api/vehicles/:id`, `POST /api/link-preview`, one `{ data } | { error }` shape.
- **Compare a pasted link:** "Add a link" (search page hint, compare tray and side-by-side panel) fetches one public page on request and reads its Open Graph / schema.org metadata (title, photo, make/model/year, seats, price per day or total). Anything missing is typed by the user. The fetch blocks private/loopback/metadata addresses at connect time, allows only http(s) on standard ports, caps redirects, size and time, and does not get around logins, paywalls or bot blocks. Up to 2 links alongside up to 3 search results; links live in this browser only.

Fixes found while testing: extra availability rows reused the first row's input id (dates went into the wrong field); the footer "Account" link made the sign-in check pass before sign-in finished; partner cards lost the visible "Verified partner" text; the new e2e test for guest checkout now runs.

Merged with PR #2 (F6 pickup check) and fixed its review findings: dashboard "out on rental" for ready and active bookings, pickup form keeps input on errors, pickup photos downscaled to fit Vercel's 4.5 MB limit, ownership checked before upload, logged cleanup, looser browser file-type check.

Last full check run (2026-11-27, after merging PR #2): lint clean, typecheck clean, 89 unit tests, 44 integration tests, 19 browser tests (local Supabase), production build, responsive audit at 5 screen sizes. All passed.

## Earlier status (2026-11-14)

### Partner feed connector (2026-11-21)

- Added an opt-in, server-side JSON feed adapter for authorized rental sources (`PARTNER_FEEDS_JSON`). It validates freshness, all-in USD price lines, allowed checkout/terms/photo hosts, and normalizes offers into search results. External cards show photos, descriptions, price breakdown, checkout and cancellation details, then link to the provider's checkout.
- No named rental company is connected; the home-page source names remain planned sources. The connector requires an approved feed endpoint and credentials. External offers cannot enter Carrus checkout, because no partner booking API is configured. See `docs/PARTNER_FEEDS.md`.
- Verified with lint, typecheck, 49 unit tests, and production build. The production build required network access to fetch the existing Cardo font.
- Added a separate external **demo checkout**: offer review, test-card validation, quote freshness and price recheck, simulated confirmation, original listing link, and demo history under Trips. Its records live in `external_demo_orders` and never create native bookings or provider reservations. Migration `20261121000001` is ready but could not be applied locally because Docker Desktop was not running during this work.
- `PROVIDER_MODE=native+demo` now supplies two fictional offers with complete example prices and links to Carrus-owned fictional source pages, so the demo checkout can be exercised locally without partner credentials. No outside company data is used.

Stack: Next.js 16 + Supabase (see DECISIONS D-001). Hosted on Vercel from `main` with a hosted Supabase project; migrations deploy through the Supabase GitHub integration.

Last full check run (2026-11-14, after the restyle): lint clean, typecheck clean, 46 unit tests, 24 integration tests, 13 browser tests, production build. All passed.

### Restyle (2026-11-14, second pass)

- Team logo (`public/carrus-logo.png`, from the PNG Mateo supplied), Cardo as the only typeface, colors from the Figma file (accent `#3f5efb`). Layout follows the mockup's structure for header, home, search results, vehicle details and compare; other pages inherit the tokens. Mateo said exact Figma fidelity is not required for now.
- Listings now show photos: six photos and the hero image were downloaded from the team's Figma file into `public/vehicles/` and `public/hero.jpg`, referenced through `vehicle_photos.storage_path`. Listings without a photo fall back to an illustration. Partner photo **upload** is still not built.
- `npm run seed:demo`: six original mock listings modeled on the mockup (Mustang, M2, 720S, Land Cruiser, Defender, Explorer) in San Jose, available for one year from the seed date. Nothing was scraped from other marketplaces (see DECISIONS D-020).
- Vehicle types now include Sports and Luxury (migration `20261114000002`).
- Wording aligned to the test plan: "N vehicles found", "No vehicles match your filters", "Max price per day", "Est. total", "Base rate (4 days × $68) / Protection / Taxes and fees / Trip total", "Mandatory fees / Estimated taxes" for the flat-fee policy, "Your card was declined."
- Home page strip shows the nine company names from the presentation as plain wordmarks with a "not connected or affiliated" note (D-019 revised).
- Favorites, Inbox, Help, Save search, Share, ratings and trip counts from the mockup are **not built** and not shown.

### F6 pickup condition check (2026-11-17, branch `feat/f6-pickup-inspection`)

- Partner: "Prepare vehicle" on a confirmed reservation, with "Vehicle is clean" and "Fuel level is Full", then "Confirm ready" (state becomes Ready for pickup, `bookings.ready_at` saved, audit event).
- Customer: "Start condition check" on a ready trip opens `/trips/[id]/pickup-check`: exterior damage, fuel level, cleanliness, one photo each for exterior, fuel gauge and interior, and an acknowledgment. Saving moves the reservation to Active. Both the trip page and the partner reservation page show the saved record with timestamped photos.
- Database: migration `20261125000001_pickup_inspections.sql` (tables `inspections` and `inspection_photos`, private bucket `inspection-photos`, functions `mark_ready_for_pickup` and `record_pickup_inspection`). The return inspection (F7) reuses the same tables with stage `return`.
- `npm run seed:sanjay` now also creates reservations #1001 (confirmed), #1002 and #1003 (ready for pickup) on archived RAV4 test units, so search results are unchanged.
- Checked so far: lint, typecheck, unit tests, production build, and the migration's functions and row-level security in an in-memory Postgres. Integration tests now run on GitHub for every pull request (`.github/workflows/integration.yml`), so team members without Docker still get results. A browser pass is still to do.
- Server actions and the proxy accept bodies up to 32 MB (three 10 MB photos) in `next.config.ts`.

### Working (real code, covered by executed tests)

- **Accounts:** sign up, sign in, sign out, password reset by emailed link (local mail catcher), profile edit, session persists across reloads. Supabase Auth; no custom password handling.
- **Search:** database-backed, exact vehicles, location + dates + radius, filters (type, max daily rate, minimum seats, trip budget, make/model/year), sort, pagination, validation messages, loading and empty states, provider-failure states.
- **Vehicle details:** specs, partner and verification status, itemized price, conditional charges, cancellation policy, availability for chosen dates.
- **Compare:** up to three vehicles, same dates, itemized side by side, fresh availability on every load, stale vehicle cannot continue.
- **Booking:** server-priced quote, preconfirmation with no side effects, sign-in that keeps the selection, checkout, persisted reservation, confirmation page that only reads.
- **Integrity:** overlapping reservations are rejected by a database exclusion constraint; duplicate submits are idempotent; price change or expired quote blocks checkout; payment after hold expiry is refunded (simulated) instead of double-booking.
- **Authorization:** row-level security on every table; customers, partners and admins see only what they should; privileged changes go through database functions. Tested with two customers and two partners.
- **Partner:** Join the Fleet application, pending state with no privileges, dashboard (listings, reservations, out-on-rental count), add/edit listing, submit for review, pause/resume/archive.
- **Admin:** approve or reject partner applications and listings, audit log.
- **Customer Trips and partner Reservations** show the same persisted booking.

### Simulated or mock (clearly labeled in the UI)

- **Payments:** simulated adapter only. Accepts three demo test cards, stores no card data, moves no money.
- **Fuel and charging prices:** approximate regional averages (mid-2026), not live prices.
- **External rental sources:** none integrated. A fictional "Demo rental source" adapter exists behind `PROVIDER_MODE=native+demo` (off by default) and supports only simulated checkout.
- **Booked revenue** on the partner dashboard is a sum of simulated payments; no payout ledger.
- **Emails:** only Supabase Auth emails, caught locally by Mailpit. No booking notifications.

### Not built yet

- Milestone C remainder: payout ledger, admin reports. (Pickup inspection F6, return inspection and fees F7, disputes F8, cancellation and refunds are built.)
- Milestone D remainder: Stripe sandbox, admin MFA, transactional email provider (the notifications outbox is ready for it). Hosting is live.
- CI runs lint, typecheck, unit tests and build (`ci.yml`) and the database integration tests (`integration.yml`) on pull requests and pushes to `main`. Browser tests still run locally only.
- Mockup alignment: the Figma mockup (see below) was received after the UI was built. Current styling is the provisional default and does **not** match it yet.

## Design reference

Figma: https://www.figma.com/design/gxRoeLKXlItVR7nLMN3eWp/Carrus-Desktop-App?node-id=10-333 (page "Carrus v2", ~60 frames, desktop 1440 wide).
Observed: serif display type, wordmark with a mountain-shaped "A", royal-blue accent, photo-led cards, nav Search / Favorites / Trips / Inbox / More, "List your car" pill, avatar menu. The file defines no Figma variables, so tokens must be read per frame.
Key frame ids: Home 37:950, Search results 37:1634, All filters 37:2086, Compare 37:2377, Trips 37:2637, Account 37:2826, Sign in 37:3058, Join the fleet 37:3089, Fleet application 37:3268, Ford Explorer details/checkout/payment/confirmation/pickup 37:7119 / 37:7308 / 37:7475 / 37:7637 / 37:7756, Host dashboard 37:7851, Add listing 37:7994, Admin verification 37:8310, Components 18:333, Assets 10:334.
The mockup conflicts with the handoff in several places; see OPEN_QUESTIONS Q-12 to Q-16 before restyling.

## Next steps (proposed order)

1. Finish Milestone C: payouts.
2. Milestone D remainder: email provider for the notifications outbox, Stripe sandbox, admin MFA.
3. Answer the remaining open questions (Q-01, Q-02, Q-06, Q-07, Q-10 to Q-12, Q-16, Q-17).

## Environment notes

- Windows 11, Node 24, Docker Desktop (installed per-user under AppData). Docker must be running before `npm run db:start`.
- `next.config.ts` turns off Cache Components (D-004). Next 16 renamed middleware to `src/proxy.ts`.
- Very long shell commands fail on Windows; write large files with an editor/tool rather than heredocs.
