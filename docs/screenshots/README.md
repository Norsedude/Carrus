# Carrus interface gallery

Captured December 5, 2026 from the current source on `feat/search-date-picker`, running locally with existing demonstration records. Desktop images use a 1440 × 1000 viewport, dark appearance, and reduced motion. Images are viewport captures; scroll within the application to see longer forms and dashboards. Vehicle illustrations and empty review queues reflect the local records.

[Project overview and setup](../../README.md)

## Discover and reserve

| Page | Preview |
| --- | --- |
| Home | [![Home](home-desktop.png)](home-desktop.png) |
| Pickup and return calendar | [![Shared date picker](trip-calendar.png)](trip-calendar.png) |
| Search, weather, and filters | [![Search](search-desktop.png)](search-desktop.png) |
| Vehicle details | [![Vehicle](vehicle-desktop.png)](vehicle-desktop.png) |
| Comparison | [![Comparison](compare-desktop.png)](compare-desktop.png) |
| Reservation review | [![Review](booking-review-desktop.png)](booking-review-desktop.png) |
| Checkout | [![Checkout](checkout-desktop.png)](checkout-desktop.png) |
| Confirmation | [![Confirmation](confirmation-desktop.png)](confirmation-desktop.png) |

## Renter workspace

| Page | Preview |
| --- | --- |
| Trips | [![Trips](trips-desktop.png)](trips-desktop.png) |
| Trip details and preparation | [![Trip details](trip-details-desktop.png)](trip-details-desktop.png) |
| Inbox dashboard | [![Inbox](inbox-desktop.png)](inbox-desktop.png) |
| Booking conversation | [![Conversation](conversation-desktop.png)](conversation-desktop.png) |
| Account and preferences | [![Account](account-desktop.png)](account-desktop.png) |

## Access and onboarding

| Page | Preview |
| --- | --- |
| Sign in | [![Sign in](login-desktop.png)](login-desktop.png) |
| Create account | [![Create account](signup-desktop.png)](signup-desktop.png) |
| Request password reset | [![Password reset request](forgot-password-desktop.png)](forgot-password-desktop.png) |
| Join the Fleet | [![Partner onboarding](join-fleet-desktop.png)](join-fleet-desktop.png) |
| Demo account access | [![Demo access](demo-desktop.png)](demo-desktop.png) |

## Host workspace

| Page | Preview |
| --- | --- |
| Partner dashboard | [![Partner dashboard](partner-desktop.png)](partner-desktop.png) |
| Add vehicle | [![Add vehicle](listing-new-desktop.png)](listing-new-desktop.png) |
| Edit vehicle, media section | [![Edit vehicle](listing-edit-desktop.png)](listing-edit-desktop.png) |
| Reservation details | [![Host reservation](reservation-desktop.png)](reservation-desktop.png) |

## Administration

| Page | Preview |
| --- | --- |
| Overview | [![Administration](admin-desktop.png)](admin-desktop.png) |
| Accounts | [![Accounts](admin-accounts-desktop.png)](admin-accounts-desktop.png) |
| Partner applications | [![Partners](admin-partners-desktop.png)](admin-partners-desktop.png) |
| Listings | [![Listings](admin-listings-desktop.png)](admin-listings-desktop.png) |
| Reservations | [![Reservations](admin-reservations-desktop.png)](admin-reservations-desktop.png) |
| Reservation detail | [![Reservation detail](admin-reservation-desktop.png)](admin-reservation-desktop.png) |
| Disputes | [![Disputes](admin-disputes-desktop.png)](admin-disputes-desktop.png) |
| Support | [![Support](admin-support-desktop.png)](admin-support-desktop.png) |
| Reports | [![Reports](admin-reports-desktop.png)](admin-reports-desktop.png) |
| Audit log | [![Audit log](admin-audit-desktop.png)](admin-audit-desktop.png) |

## Coverage and reproduction

All seven earlier standalone screenshot assets have been refreshed. This gallery covers 31 distinct page views plus the date-picker dialog. The following conditional routes are not represented as completed workflows:

- Pickup condition check requires a reservation ready for pickup and driver documents; return inspection requires an active rental with a pickup inspection. The existing local reservation is confirmed, so both routes redirect to its details page.
- Renter disputes require a completed rental with return charges. Admin dispute detail requires a dispute record. Neither exists in the current local records.
- External source and external checkout/confirmation screens depend on an enabled provider and a demo order.
- Password completion requires a recovery session. The production site-password gate is disabled during local development.
- `/booking/new` and `/external/checkout/new` are transition routes rather than separate stable screens.

Historical screenshots embedded in original course PDFs and presentations remain part of those original deliverables.

With the local backend, fixture accounts, and development server available, run `node scripts/capture-screenshots.mjs`, then `node scripts/capture-screenshot-details.mjs`. The first command writes a route/status report and rejects redirects so they cannot be mistaken for the requested screen. The second refreshes review, checkout, the selected vehicle, and calendar. It creates one short-lived quote but does not submit a booking or payment. Neither script reseeds the database. Fixture dates are December 10–13, 2026; change them and the calendar selectors together for later captures.
