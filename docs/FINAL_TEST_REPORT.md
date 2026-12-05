# Carrus full test report

Date: December 5, 2026 (Pacific)
Tested main commit: f89ba7b833adf1eb9412c71f9fd07fa82aee2cf6

All 313 tracked files were mirrored from main into the local test workspace before testing. Runtime source, tests, scripts, and migrations contained no extra files. Tests used the local Docker Supabase stack at 127.0.0.1, with all 20 migrations applied.

| Check | Result |
| --- | --- |
| ESLint | Passed |
| TypeScript | Passed |
| Unit tests | 181 passed across 23 files |
| Database integration tests | 95 passed across 11 files |
| Standard Chromium browser suite | 53 passed; 3 Fleet scenarios deferred to demo configuration |
| Carrus Fleet browser suite with demo mode enabled | All 3 deferred scenarios passed |
| Production build | Passed |

Total: 332 tests passed, 0 failures, 0 scenarios left untested.

Browser coverage includes search, comparisons, booking and checkout, payment failures, guest access, account registration and password reset, partner/admin flows, calendars and fuel filters, documents and pickup preparation, trips and cancellation, messaging and conversation history, Inbox tasks and pane resizing, FAQ accessibility, and theme switching/persistence/failure handling. Fleet tests cover guest checkout, changing dates on existing orders, and the legacy demo-listing redirect.

Browser tests ran serially after integration tests to avoid fixture-reset interference. Public demo mode was enabled only for the Fleet pass. The normal localhost configuration and Sanjay preview fixtures were restored afterward. Production was not reseeded or modified by this test run. The source repository remained clean on main.

Logs: full-integration.log, full-browser.log, full-fleet-browser.log in this directory.
