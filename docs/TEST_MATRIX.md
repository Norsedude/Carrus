# Acceptance test matrix

Status reflects tests actually executed on 2026-11-14 against local Supabase (46 unit, 24 integration, 13 browser, all passing). "Not built" means the feature does not exist yet, so the case cannot run.

Levels: U = `tests/unit`, I = `tests/integration`, E = `tests/e2e` (real browser).

| ID | Expectation | Status | Where |
|---|---|---|---|
| TC-S01 | Four standard results with totals $240 / $270 / $210 / $330 | Pass | I, E |
| TC-S02 | Dec 14–17 shows only CAR-002 | Pass | I, E |
| TC-S03 | Empty location blocked | Pass | U, E |
| TC-S04 | Return before pickup blocked | Pass | U, E |
| TC-C01 | Compare two | Pass | E |
| TC-C02 | Compare three | Pass | E |
| TC-C03 | Fourth blocked | Pass | E |
| TC-C04 | Newly unavailable compared vehicle cannot book | Pass | I, E |
| TC-B01 | One successful $240 booking | Pass | I, E |
| TC-B02 | Booking retrievable after refresh | Pass | I, E |
| TC-B03 | CUSTOMER-02 overlap Dec 11–14 denied | Pass | I |
| TC-B04 | Duplicate submit yields one booking | Pass | I |
| TC-P01 | Partner listing saved with all values. Deviation: it is "Pending review" and public only after admin approval, not published immediately as the test plan says (Q-17). Photo upload step not built. | Partial | I, E |
| TC-P02 | Rate edit $60 → $65 persists | Pass | I, E |
| TC-P03 | Missing daily rate rejected | Pass | I, E |
| TC-P04 | Negative daily rate rejected | Pass | I, E |
| TC-FR01 | SUV filter gives Equinox, RAV4, CR-V | Pass (logic only) | U; not run in a browser against the Sanjay seed |
| TC-FR02 | Clear gives seven | Pass (logic only) | U |
| TC-FR03 | Max $100 + seven seats gives Sienna | Pass (logic only) | U |
| TC-FR03/04 | Invalid seats (0, 16, 2.5) rejected with message and restored, results unchanged; buttons clamp at 1 and 15; 15 seats + $100 gives none | Pass | U (logic), E (typed 16 and 2.5 with Apply, on Mateo data). Note: this file numbers the FR cases as the handoff did; the test plan's FR02–FR04 map to the rows above. |
| TC-PT01 | RAV4 daily/total breakdown ($356.40) | Pass (calculation only) | U; page not checked against Sanjay seed |
| TC-PT02 | Fee policy shown | Not run | Conditional charges are displayed, no test asserts them |
| TC-PT03a | 30-day rental accepted | Pass | U |
| TC-PT03b | 31-day rental rejected | Pass | U |
| TC-PT04 | Declined payment: no booking or charge, availability released | Pass | I, E |
| TC-PC01 | Partner marks #1001 ready (both boxes required, owner only, once) | Written, not yet run | I (`tests/integration/inspection.test.ts`). SQL logic also checked in an in-memory Postgres on 2026-11-17 |
| TC-PC02 | Customer saves #1002 check with three photos; Active; partner sees the same record | Written, not yet run | I |
| TC-PC03 | Missing interior photo blocked, nothing saved | Pass (logic only); I written, not yet run | U, I |
| TC-PC04 | notes.pdf and big.jpg refused, nothing stored | Pass (logic only); I written, not yet run | U, I |
| TC-RA01 | Partner returns #1004 with Light dirt: change flagged, no fee, completed, customer told "No additional charges" | Pass (logic, unit + in-memory Postgres 2026-11-29); I written, runs in CI | U, I (`tests/integration/return-inspection.test.ts`) |
| TC-RA02 | #1005 returned at 1/2 tank and Dirty: fuel $40.00 + cleaning $50.00, total charged $446.40, both records and fees visible to customer and partner only | Pass (logic, unit + in-memory Postgres 2026-11-29); I written, runs in CI | U, I |
| TC-RA03 | notes.pdf and big.jpg refused on the return form; nothing stored, no fee | Pass (logic only); I written, runs in CI | U, I |
| TC-RA04 | Blank fuel level and missing photos refused with both messages | Pass (logic only); I written, runs in CI | U, I |
| TC-DS01 | Customer disputes the $50.00 cleaning fee on #1008: "Dispute #D-2002 submitted", fee On hold, status Under review, admin notified | Pass (logic, unit + in-memory Postgres 2026-11-30); I written, runs in CI | U, I (`tests/integration/disputes.test.ts`) |
| TC-DS02 | Admin reverses #D-2001 on #1010: fee reversed, total $446.40 to $396.40, Resolved, customer notified, decision logged with admin and time | Pass (logic, in-memory Postgres 2026-11-30); I written, runs in CI | I |
| TC-DS03 | Blank and "short" reasons refused with "Enter a reason (at least 10 characters)."; no dispute created | Pass (logic, unit + in-memory Postgres); I written, runs in CI | U, I |
| TC-DS04 | #1011 returned 8 days ago: button disabled, "The 7-day dispute window has ended", no dispute possible | Pass (logic, unit + in-memory Postgres); I written, runs in CI | U, I |
| TC-PR01 | Preconfirmation correct, no booking side effect | Pass | E |
| TC-PR02 | Stale availability blocks | Pass | I, E |
| TC-PR03 | Login retains selection | Pass | E |
| TC-CK01 | Valid simulated fields accepted | Pass | U, E |
| TC-CK02 | Declined payment handled | Pass | I, E |
| TC-CK03 | Missing required payment field blocked | Pass | U, E |
| TC-BC01 | Correct confirmation | Pass | E |
| TC-BC02 | Refresh idempotent | Pass | I, E |
| TC-BC03 | Back/resubmit idempotent | Pass | I (same key replay), E (back then revisit) |
| TC-BC04 | CUSTOMER-02 cannot read CUSTOMER-01 confirmation | Pass | I, E |

## Milestone B (2026-11-27)

| Case | Expectation | Result | Where |
|---|---|---|---|
| MB-RTB01 | Request-mode checkout creates a pending request that holds the car; partner approves; both notified | Pass | I, E |
| MB-RTB02 | Other partner cannot answer; answering twice is a no-op | Pass | I |
| MB-RTB03 | Decline frees the car, refunds, shows the reason | Pass | I |
| MB-RTB04 | No answer by the deadline expires the request and refunds; late approval refused | Pass | I |
| MB-N01 | Notifications are private, markable read, not insertable by users | Pass | I, E |
| MB-SS01 | Saved searches private by RLS, URLs rejected, save/reopen/delete in the UI | Pass | I, E |
| MB-AV01 | Multiple availability windows saved; calendar shows available/booked days | Pass | U, I, E |
| MB-PH01 | Photo stored in public bucket; only the owner can attach; non-images and >10 MB refused | Pass | U, I, E |
| MB-RL01 | Rate limiter allows N per window, then refuses; server-only | Pass | I |
| MB-LK01 | Pasted link: private addresses blocked; metadata parsed (JSON-LD, Open Graph, $/day); manual entry; compared side by side | Pass | U, E |
| MC-CX01 | Customer cancels ≥24 h before pickup: full refund, car freed, replay safe | Pass | U, I, E |
| MC-CX02 | Late customer cancellation keeps one day's rate; pending request withdrawn free | Pass | U, I |
| MC-CX03 | Partner cancels with required reason; other partners and customers refused | Pass | I, E |
| MC-TP01 | Trip planner: stops, map, miles, fuel/charging cost and total | Pass | U, E |
| MC-LOC01 | Searches outside the Bay Area (built-in and geocoded) return area-specific demo results and prices | Pass | U, E |
| MC-DEMO01 | Demo page signs in as demo partner/customer; accounts are idempotent | Pass | I, E |
| MC-AV01 | Profile photo upload (content-checked, owner only) shows in the header | Pass | I, E |
| MC-FL01 | Fleet page shows listing photos and labeled sample reviews | Pass | E |
| MC-PP01 | Demo card on file preselected; checkout works without typing a card (guest and signed in) | Pass | U, E |
| MC-PP02 | Trip page shows car, host, pickup place, map, directions, host instructions, checklist, at-pickup steps | Pass | E |
| MC-PP03 | Agreement signed once; license/insurance upload content-checked; wrong type refused | Pass | U, I, E |
| MC-PP04 | Paperwork readable only by renter, host, admin; not writable by users; bucket private; signed links work | Pass | I, E |
| MC-PP05 | Guest inbox: to-dos and own messages only; mark read; host inbox shows tasks and paperwork | Pass | I, E |
| MC-PP06 | Guest completes pickup photos without an account | Pass | E |
| MA-SUP01 | Admin permanently deletes a support ticket after confirming; the row is gone for admin and sender; audit keeps only the ticket number and optional reason; customers, partners and visitors cannot delete | Pass (CI, PR #11, 2026-12-05) | I (`tests/integration/support.test.ts`) |
| MB-API01 | `/api/search` matches the search page; invalid input returns `{ error }` | Pass | manual (curl) |

## Added coverage (not in the source test document)

Passing: sign up / sign in / wrong password / sign out / session persistence (E); password reset by emailed link (E); profile ownership (I); role-escalation attempts by a customer (I); partner cross-account access (I); unpublished listing invisible (I); unverified partner cannot list (I, E); true simultaneous holds by two customers (I); block racing a booking (I); price change and expired quote (I); payment success after hold expiry refunded (I); idempotency key reuse with different input (I); adjacent rentals allowed (I); provider partial and total failure, timeout (U); daylight-saving billable days (U); radius boundary (U).

Not covered yet: webhook replay (no webhooks exist), notification email retries (no email provider), keyboard-only browser runs, bulk sync, wallets, deposits, moderation appeals, reports, payouts, reviews.
