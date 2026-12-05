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
| Production build | Pending |
| GitHub CI and integration tests | Pending PR |
| Search calendar browser tests | Pending |

The earlier complete application test run remains recorded in [FINAL_TEST_REPORT.md](FINAL_TEST_REPORT.md); its results belong to the source commit named there.

## Deployment record

PR, merge commit, production app status, Supabase integration status, and signed-in hosted smoke checks are pending. A successful merge alone is not confirmation that the build is live. Follow [the release checklist](DEPLOYMENT.md#release-checklist).
