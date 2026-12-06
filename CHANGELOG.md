# Carrus patch notes

Updates are listed newest first. A merge into `main` starts deployment; the update is live only after the app deployment and database migrations both succeed. See [deployment checks](docs/DEPLOYMENT.md#release-checklist).

## 2026-12-05 - Final Carrus version: remove support tickets and presentation cleanup

### New for administrators

- **Delete support tickets.** In **Admin → Support**, open **Delete ticket…** on any ticket, optionally give a reason, tick the confirmation box, and select **Delete permanently**. Use it for spam, abusive text, or test messages.
- Deletion removes the ticket and the sender's name, email and message for good. There is no undo. The audit log records only that the ticket number was deleted, by which administrator, and the optional reason. It never copies the message.
- Only administrators can delete tickets. Customers, partners and visitors cannot, even for their own tickets.

### Cleanup

- Reviewed the source code, documentation, screenshots and the live public pages for inappropriate or unprofessional content. The source and public site copy needed no wording changes. A leftover pre-launch TODO about the intentionally fictional support phone number was replaced with an accurate note.
- Removed leftover empty build folders and stale build backups from the local working copy. Users' listings and bookings on the hosted site are unchanged.
- The README now shows the hosted-preview site password on the same line as the Vercel link.

### Release requirements

- **Migration:** `20261207000001_support_request_delete.sql` adds the `admin_delete_support_request` database function. It changes no existing tables or data. No environment variable changes.
- After deployment, sign in as an administrator and delete one inappropriate or test ticket from **Admin → Support**. Confirm that the ticket disappears and that the **Audit log**, filtered to **Support**, shows `support.deleted` with the ticket number.

## 2026-12-05 - Live website screenshot showcase

- Replaced the local gallery with 26 actual captures from the deployed Carrus website, including photographed search results, comparison, vehicle details, review, checkout, trips, Inbox, and populated admin pages.
- Added live dispute-review coverage and updated README captions and image provenance. Browser chrome is cropped out; no vehicle photographs or UI content were substituted.
- Filtered accounts and partner review to demonstration records, and support to the Answered view. Removed seven obsolete local-only screenshot assets; their earlier versions remain recoverable from Git history.
- Captured the available Customer/Admin views without changing reservation states, submitting payments, sending messages, or resolving review items. One temporary quote was opened for checkout screenshots.
- Validation: live page and calendar inspection, image contact-sheet review, documentation link checks, and whitespace checks. No runtime code, migrations, or configuration changes.

## 2026-12-05 - Final Carrus build and interface showcase

- Finalizes the shared pickup/return search calendar together with the course project documentation and interface showcase.
- Refreshed all seven earlier standalone screenshot assets and expanded the gallery to 32 images covering renter, host, authentication, checkout, and administrative views.
- Added a feature overview, role-specific highlights, prototype scope, and a linked full screenshot gallery to the README. The gallery explicitly identifies workflows unavailable in the current fixture data.
- Added repeatable local screenshot capture scripts. Captures do not reseed records or submit reservations; review/checkout capture creates a temporary price quote.
- No new migrations or environment variables. Existing production migration requirements remain unchanged.
- Released through [PR #9](https://github.com/Norsedude/Carrus/pull/9), merge `0172d80`. Vercel production and Supabase integration succeeded, confirmed December 5 at 2:49 p.m. Pacific. Lint, TypeScript, 181 unit tests, 95 integration tests, production build, and 4 local calendar browser scenarios passed. Signed-in hosted smoke checks remain pending. See [the final release record](docs/FINAL_RELEASE.md).

## 2026-12-05 - Final build: pickup and return calendar

- Click Pickup or Return anywhere in the search bar to open the calendar. Starting from Pickup lets you choose both dates and times in one window.
- The Return step shows your pickup date and time. The highlighted trip moves with your proposed return date, including across months.
- Pick a time in 15-minute increments or enter exact minutes. Apply saves both choices, and Escape discards the draft.
- Changing dates on search results keeps your filters. The app blocks a return at or before pickup and still checks dates on the server. Search works with native inputs when JavaScript is disabled.
- No migrations or configuration changes are required. See the [final test report](docs/FINAL_TEST_REPORT.md) and [demo walkthrough](docs/course/DEMO.md).

## 2026-12-05 - Final course project package

- Added a final project README with a dark-mode gallery, renter and partner workflows, local setup instructions, and a system overview.
- Indexed the original coursework and added the repository submission PDF, final test report, and demo walkthrough.
- This documentation update requires no migrations or configuration changes.

## 2026-12-05 — Clearer light mode and reliable theme switching

Released through [PR #8](https://github.com/Norsedude/Carrus/pull/8). Production app deployment and the Supabase integration succeeded for merge commit `f411be9` (confirmed December 5 at 2:29 a.m. Pacific). Feature testing passed locally; the signed-in production smoke check remains pending.

### Improved

- Softer page backgrounds and warm cards reduce glare. Darker text, clearer borders, and visible keyboard focus make forms and navigation easier to read.
- All five accent choices have richer colors. Primary buttons follow the selected accent, and vehicle marketing photos retain more color in light mode.

### Fixed

- The header button switches directly between light and dark. It no longer cycles through System, which could make a click appear to do nothing. System is still available in account preferences.
- System mode continues to follow the device after saving preferences, navigating, or reloading. The header icon and label match the visible theme, including live previews in account settings.
- The control waits while a theme is being saved. A failed save restores the previous preference and shows a retry message.

### Release checks

- Local validation: **181 unit tests**, **12 repeated theme browser checks**, lint, TypeScript, and production build passed. The light-mode preview also passed **3 FAQ browser scenarios**, desktop/mobile layout checks, and contrast checks across all five accents.
- No new database migrations or environment variables are required.
- After deployment, toggle light/dark several times, reload and navigate to another page, then save System in account settings and confirm it follows the device. Check the homepage, sign-in form, and Inbox in both modes.

## 2026-12-05 — Homepage FAQ

Includes [Beepmay's FAQ PR #7](https://github.com/Norsedude/Carrus/pull/7).

### New and improved

- Nine expandable answers on the homepage cover booking, insurance uploads, driver documents, additional drivers, cancellation, accidents, delivery, discounts, and cleaning/return fees.
- Open the section directly at `/#faq`. Answers work with a mouse, keyboard, or JavaScript disabled, and fit mobile screens.
- Answers describe the app's implemented behavior: guest checkout is available, driver documents are required before pickup, and late cancellation can retain one day's rate. Cleaning fees account for the car's condition at pickup.
- Insurance, license, additional-driver and safety wording avoids presenting unconfirmed real-rental policies or services as established Carrus guarantees. Bookings and payments are identified as simulated.

### Release checks

- Local validation: **181 unit tests**, **3 FAQ browser scenarios**, lint, TypeScript, and production build passed.
- Integrated with current `main`, including the Inbox release. No new database migrations or environment variables are required for this patch.
- After deployment, open the homepage FAQ, expand an answer, and test keyboard interaction and a phone-width layout. CI and database integration checks must pass before merge.

## 2026-12-05 — Inbox dashboard and booking conversations

Includes [Sanjay's customer/host chat PR #6](https://github.com/Norsedude/Carrus/pull/6) and the expanded Inbox experience.

### New

- **One place for messages.** Inbox now has a dashboard with conversations, outstanding steps, recent bookings, and updates.
- **A conversation for each partner booking.** It appears as soon as a reservation is created. Open it from Inbox, Trips, the confirmation page, or the host's reservation page.
- **See who you are talking to.** Conversation rows and headers show the other person's profile name and photo, with initials when no photo is available.
- **Know what to do next.** Inside a conversation, the task panel shows only that booking's steps. Required actions are highlighted; waiting and completed steps have separate labels. Hosts and renters see the actions relevant to their role.
- **Booking details stay with the conversation.** The beginning of the thread shows the vehicle, booking status, dates, and pickup location.
- **Help starting a conversation.** Suggested opening replies adapt to the booking's status, including pickup preparation, returns, and a greeting for completed trips. Choose **Use this reply**, edit, and send. Suggestions are not sent automatically.
- **Adjust your workspace.** Drag the conversation and booking-detail dividers, or use arrow keys when a divider is focused. Adjust the split between Tasks and Updates, resize the message box, and use the reset icon to restore default pane sizes. Pane sizes are saved on the device.

### Improved and fixed

- A wider chat area, a conversation sidebar, and visible Tasks and Updates panels on desktop. Mobile section tabs keep everything accessible without scrolling down the whole page.
- Unread counts, message previews, inbox notifications, and automatic refresh while Inbox is open. Messages remain unread when the mobile chat pane is hidden.
- Past conversations stay accessible. Older messages can be loaded beyond the previous 500-message cutoff.
- Marking a booking's updates as read leaves other bookings' updates unread.
- Concurrent sends now respect the message rate limit. Enter no longer sends unfinished IME composition text.
- A fuel-type migration can now resume safely when the hosted database already has the column. Existing host fuel selections are preserved, so this earlier deployment issue no longer blocks later migrations.

### Availability

- Host chat covers Carrus partner reservations. External Fleet demo orders have no host account and are not included.
- Sending is available for live reservations and for 30 days after a completed return. Cancelled, declined, expired, and older completed conversations remain read-only.
- Guests retain access to bookings made in their browser. Other users cannot open those conversations.

### Release checks

- Local validation: **178 unit tests**, **12 browser scenarios**, lint, TypeScript, and production build passed.
- Two migrations are required, in order: `20261206000001_booking_messages.sql`, then `20261206000002_conversation_inbox.sql`.
- No new environment variables are required. Existing reservations appear automatically; no reseeding or database reset is needed.
- Deployment verification: open Inbox, test a renter/host reply, confirm booking-specific tasks, and check history and resizing. Follow the [release checklist](docs/DEPLOYMENT.md#release-checklist) before announcing the patch as live.

## Adding future patch notes

Add a dated entry above the previous release. Describe what users can do, what changed, and what was fixed in plain language. Include any required migration, configuration change, or limitation. Keep internal implementation detail in [the progress log](docs/PROGRESS.md), and record deployment confirmation using the checklist rather than assuming that a merge means the site is already live.
