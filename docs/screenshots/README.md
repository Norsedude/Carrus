# Carrus live interface gallery

All 26 images in this directory were captured directly from [carrus-mks.vercel.app](https://carrus-mks.vercel.app/) on December 5, 2026, using the signed-in admin session supplied by the project owner. These are actual browser screenshots of the deployed course prototype and its existing hosted demonstration records. Vehicle photos are those rendered by the website. No local server, substituted images, or generated UI mockups were used for these captures.

Browser chrome is cropped out, wide captures are scaled to at most 1920 pixels, and the calendar is cropped to its dialog. The reservation oversight image is cropped above the inspection thumbnails. Account search is filtered to `carrus.demo`, partner applications to Awaiting review, and support to Answered to avoid publishing personal contacts or user-entered ticket content. No approvals, messages, reservations, payments, or disputes were submitted. Opening review/checkout created one short-lived quote without reserving the car.

[Project overview and setup](../../README.md)

## Discover and reserve

| Live page | Screenshot |
| --- | --- |
| Home | [![Home](home-desktop.png)](home-desktop.png) |
| Shared pickup/return calendar | [![Calendar](trip-calendar.png)](trip-calendar.png) |
| Search, weather, filters, and photographed inventory | [![Search](search-desktop.png)](search-desktop.png) |
| Mustang listing | [![Vehicle](vehicle-desktop.png)](vehicle-desktop.png) |
| Explorer, Mustang, and Land Cruiser comparison | [![Comparison](compare-desktop.png)](compare-desktop.png) |
| Reservation review | [![Review](booking-review-desktop.png)](booking-review-desktop.png) |
| Checkout (not submitted) | [![Checkout](checkout-desktop.png)](checkout-desktop.png) |
| Existing F-150 reservation confirmation | [![Confirmation](confirmation-desktop.png)](confirmation-desktop.png) |

## Trip and account workspace

| Live page | Screenshot |
| --- | --- |
| Trips and pickup map | [![Trips](trips-desktop.png)](trips-desktop.png) |
| F-150 trip details and pickup preparation | [![Trip details](trip-details-desktop.png)](trip-details-desktop.png) |
| Inbox dashboard | [![Inbox](inbox-desktop.png)](inbox-desktop.png) |
| Booking conversation and suggested openings | [![Conversation](conversation-desktop.png)](conversation-desktop.png) |
| Account | [![Account](account-desktop.png)](account-desktop.png) |
| Request password reset (not submitted) | [![Recovery](forgot-password-desktop.png)](forgot-password-desktop.png) |
| Join the Fleet | [![Onboarding](join-fleet-desktop.png)](join-fleet-desktop.png) |

## Administration

| Live page | Screenshot |
| --- | --- |
| Overview with populated review queues | [![Administration](admin-desktop.png)](admin-desktop.png) |
| Demo accounts search | [![Accounts](admin-accounts-desktop.png)](admin-accounts-desktop.png) |
| Pending partner applications | [![Partners](admin-partners-desktop.png)](admin-partners-desktop.png) |
| Listing review with vehicle photographs | [![Listings](admin-listings-desktop.png)](admin-listings-desktop.png) |
| Reservations | [![Reservations](admin-reservations-desktop.png)](admin-reservations-desktop.png) |
| Land Cruiser reservation and assessed return fee | [![Reservation detail](admin-reservation-desktop.png)](admin-reservation-desktop.png) |
| Disputes queue | [![Disputes](admin-disputes-desktop.png)](admin-disputes-desktop.png) |
| Dispute review and decision form (not submitted) | [![Dispute review](admin-dispute-detail-desktop.png)](admin-dispute-detail-desktop.png) |
| Support, Answered filter (empty) | [![Support](admin-support-desktop.png)](admin-support-desktop.png) |
| Reports | [![Reports](admin-reports-desktop.png)](admin-reports-desktop.png) |
| Audit log | [![Audit log](admin-audit-desktop.png)](admin-audit-desktop.png) |

## Coverage

The supplied account has Customer and Admin roles. Partner-only fleet editing and inspection forms were not captured through this session. Sign-in and signup redirect an authenticated user to Account. Pickup checks, renter disputes, external checkout, and password completion require the matching booking state, provider order, or recovery session. The gallery does not substitute local images for those unavailable screens. Seven obsolete local-only assets were removed; earlier versions remain in Git history.

The local capture scripts under `scripts/` remain development utilities. They do not reproduce this live gallery or contain production credentials. To refresh this gallery, sign into the hosted website, capture the corresponding visible pages, inspect for private information, and update this capture note.
