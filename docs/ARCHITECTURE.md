# Carrus system guide

## Request and data flow

- **Search.** The App Router page and JSON search endpoint share validation and adapters under [src/server/search](../src/server/search). Native inventory comes from published Carrus records with availability and occupancy. Optional feeds and generated Fleet listings are enabled by configuration.
- **Quote and checkout.** Pages and [server actions](../src/app/actions) call the booking and quote services. Database migrations define the schema, booking functions and constraints for occupancy. Simulated checkout records outcomes, and request bookings have a partner decision step.
- **Trip lifecycle.** Trips exposes documents, requirements, pickup and return records, cancellation, and charges. Partners can prepare and inspect reservations. Admins can review disputes and reverse or retain simulated charges.
- **Inbox.** Native reservations have one conversation. The server determines whether the signed-in role or guest browser can see it, loads its tasks and updates, and records messages. The UI refreshes periodically. Generated opening replies are editable templates. External checkout orders have no Carrus host conversation.
- **Identity and storage.** Supabase Auth manages accounts and sessions. Postgres row-level policies scope exposed rows and application services check role/booking ownership for privileged writes. Supabase Storage serves listing assets and protects sensitive paperwork and condition uploads.

## Connected services

| Service | App behavior |
| --- | --- |
| Hosted Supabase or the local Docker stack | Same versioned schema and application integration. Local Studio and Mailpit support evaluation |
| Open-Meteo | City/place suggestions and weather. Known locations are available locally |
| OSRM | Driving directions with an approximate estimate when routing is unavailable |
| OpenStreetMap | Tiles for Leaflet maps |
| NHTSA vPIC and Wikimedia | Optional public demo vehicle metadata and credited photos. Wikimedia also supplies selected listing stock art |
| Fontshare | Display and interface typefaces, with CSS fallbacks |
| Authorized partner feeds | Optional server-side inventory contract documented in [PARTNER_FEEDS.md](PARTNER_FEEDS.md) |
| GitHub Actions, Vercel, Supabase GitHub integration | Repository checks, production app deploy, and hosted database updates. See [DEPLOYMENT.md](DEPLOYMENT.md) |

The [README](../README.md#architecture-and-integrations) lists the five JSON routes. Route implementations are under [src/app/api](../src/app/api). Configuration is documented in [.env.example](../.env.example) and enforced in [src/lib/env.ts](../src/lib/env.ts).

## Final build boundaries

This is a course prototype. Payments, provider checkout, and pricing for generated Fleet inventory are simulated. Real hosted accounts and uploaded documents are separate from the disposable local fixtures. The hosted preview has a shared site-access gate and then application sign-in. The local build can be evaluated without hosted credentials.
