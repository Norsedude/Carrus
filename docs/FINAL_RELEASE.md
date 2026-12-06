# Final Carrus release — December 5, 2026

The final Carrus version adds permanent deletion of support tickets for administrators and completes a presentation review of the code, documentation, screenshots and live public pages. It builds on the shared pickup/return calendar release recorded below.

## Final version: support-ticket deletion

- Admin → Support → **Delete ticket…** removes a ticket and the sender's name, email and message after a confirmation box is ticked. The audit log keeps only `support.deleted`, the ticket number and an optional reason (D-061).
- Migration `20261207000001_support_request_delete.sql` adds `admin_delete_support_request`; no table, data or environment changes.
- Content review found no offensive or unprofessional wording in source or live site copy. A pre-launch TODO about the fictional support phone number became an explanatory comment. By the owner's decision, users' hosted listings and bookings, and the screenshots that show them, are unchanged.

| Check | Result |
| --- | --- |
| Local lint, TypeScript, unit tests | Passed; 181 unit tests across 23 files |
| Local migration | Applied to the local Supabase stack |
| GitHub CI (lint, TypeScript, unit tests, production build) | Passed on [PR #11](https://github.com/Norsedude/Carrus/pull/11) |
| Database integration tests | Passed in CI; 99 tests across 12 files, including 4 new support-deletion cases |
| Vercel preview | Passed |

Browser tests were not rerun for this release; the last full browser run is recorded in [FINAL_TEST_REPORT.md](FINAL_TEST_REPORT.md). The production deployment record is added below after merge.

## Calendar and documentation release

The earlier final-build release included the shared pickup/return calendar at source commit `9bdfe61`, the finalized project documentation, and the current interface gallery.

## Release scope

- README product description, renter/host/admin feature highlights, interface showcase, setup and architecture.
- 26 actual deployed-site screenshots, including photographed inventory, booking views, and populated administrative queues. These supersede the initial local gallery; role-dependent coverage gaps are documented in the gallery.
- Updated patch notes, progress log, demo walkthrough, and repository submission guide.
- Repeatable local capture scripts; no production data resets or new migrations/configuration.

## Verification

| Check | Final release result |
| --- | --- |
| Screenshot visual inspection | Contact sheet reviewed; duplicate redirected captures excluded |
| README and gallery links | All local Markdown targets exist |
| Whitespace | `git diff --check` passed |
| Local lint, typecheck, unit tests | Passed; 181 unit tests across 23 files |
| Production build | Passed in GitHub CI and Vercel; local build was stopped after stalling without compiler output |
| GitHub CI and integration tests | Passed on PR #9 release commit `380ee7a`; 95 integration tests across 11 files |
| Search calendar browser tests | All 4 Chromium scenarios passed locally |

The earlier complete application test run remains recorded in [FINAL_TEST_REPORT.md](FINAL_TEST_REPORT.md); its results belong to the source commit named there.

## Deployment record

- [PR #9](https://github.com/Norsedude/Carrus/pull/9) merged December 5, 2026 at 2:48:26 p.m. Pacific as `0172d803831a3406bcd295ee43773ff76a724a2e`.
- [GitHub CI](https://github.com/Norsedude/Carrus/actions/runs/47578494224) and [database integration tests](https://github.com/Norsedude/Carrus/actions/runs/47578494209) passed on the exact PR head before merge. The Vercel preview also passed.
- [Vercel production deployment](https://vercel.com/mateo-854e/carrus/Fjrdzk7VN77dvYHk2Ab7AzJZZEQT) reported success for that merge commit, confirmed at 2:49 p.m. Pacific.
- Supabase's GitHub integration check reported success for the same merge commit, confirmed at 2:49 p.m. Pacific. No migrations were added in this release.
- The hosted root URL returned HTTP 200 at the expected `/site-access?next=%2F` password gate. Signed-in hosted search/calendar and role-specific smoke checks remain pending; no production credentials were supplied in this release session.
- Localhost was restarted for continued testing. Existing local records were preserved.

This record is a documentation-only follow-up to the validated and deployed merge. Follow [the release checklist](DEPLOYMENT.md#release-checklist) for remaining signed-in smoke checks.

## Live gallery follow-up

After the owner signed into the hosted admin account on December 5, the gallery was recaptured from the production website. All 26 current PNGs are live browser captures, cropped and scaled without altering webpage content. Seven obsolete local-only assets were removed. The gallery records filters and coverage limitations.

Signed-in page-rendering smoke checks now cover search, comparison, photographed listings, quote review, checkout, trip/confirmation, Inbox and conversation, account, onboarding, recovery request, administrative sections, and dispute review. The shared return calendar opened with the selected trip. Full transactional production smoke checks remain unperformed: no payment, booking, message, approval, return inspection, or dispute decision was submitted. No production data was reseeded; opening checkout created one temporary quote.

Image contact-sheet review, documentation-link checks, and whitespace checks passed. This follow-up changes images and Markdown only; the application code and migration set remain those validated for PR #9.
