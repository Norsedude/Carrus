# Carrus patch notes

Updates are listed newest first. A merge into `main` starts deployment; the update is live only after the app deployment and database migrations both succeed. See [deployment checks](docs/DEPLOYMENT.md#release-checklist).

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
