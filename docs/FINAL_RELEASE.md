# Final Carrus release — December 5, 2026

This is the final build designated by the project owner. It includes the shared pickup/return calendar at source commit `9bdfe61`, the finalized project documentation, and the current interface gallery.

## Release scope

- README product description, renter/host/admin feature highlights, interface showcase, setup and architecture.
- 32 screenshots: all seven prior standalone assets refreshed, with expanded page coverage and explicit fixture-dependent gaps.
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
