# QUADTRACK — test results and feature status (17 Dec 2026)

## What was tested, and how

| Area | Method | Result |
| --- | --- | --- |
| Database workflow (state machine, roles, assignments, hubs) | `supabase/tests/workflow_test.sql` run against the live project as 12 temporary users | **21/21 passed** |
| Row Level Security | Same users, reads as the `authenticated` role | Unrelated customer saw 0 shipments, 0 events, 0 custody rows; audit log visible to admins only |
| Supabase security advisor | `get_advisors(security)` | No tables without RLS. Two warning types, both expected: signed-in users can call the workflow functions (each checks the caller's role inside), and leaked-password protection is off (a dashboard toggle) |
| Email dedupe | Outbox after a full journey | 12 emails queued (6 events × seller and customer), 12 unique event keys |
| TypeScript | `npm run typecheck` | 0 errors |
| Lint | `oxlint src` (kit excluded) | 0 errors, style warnings only |
| Production build | `npm run build` | Succeeds |
| Visual check | Production build in headless Chrome with WebGL2 (SwiftShader), desktop 1280–1440 px and phone 390 px, light and dark | Liquid Glass renders through its WebGL2 engine; no page errors. Dashboard screenshots used **mocked API responses** (the build sandbox cannot reach Supabase), so they test layout, not data |

### Workflow checks (21)
Passed: sign-up that asks for `admin` gets `customer` · Super Admin grants Admin · Admin cannot grant Admin · Admin cannot demote the Super Admin · unapproved seller cannot create · seller creates shipment, gets `QT-2026-0001`, verified customer linked automatically · duplicate approve refused · route planned (two hubs) · wrong partner cannot record pickup · pickup before accepting refused · pickup recorded · destination hub cannot receive early · origin hub receives 9 of 10 packages and the integrity flag is set · dispatched · in transit with a delay · destination hub receives · last-mile partner assigned, collects and delivers · unrelated customer cannot confirm receipt · customer confirms receipt · pickup after delivery refused · editing history refused.

## Feature status

### Completed and tested
- Seven roles with role-based dashboards, navigation and redirects; protected routes; suspension.
- Staff roles can never be self-assigned; Super Admin only through the server-side bootstrap.
- Seller multi-step application, admin review (approve, under review, reject with reason, suspend, reinstate).
- Delivery partner application and review.
- Shipment creation with validation, unique tracking IDs `QT-YYYY-NNNN`, package records.
- Coordinator approval/rejection, route planning (direct / one hub / interstate), per-leg partner assignment, pickup scheduling.
- The full status state machine with role, assignment, hub and stage checks, and duplicate-scan protection.
- Shipment Passport (custody records), integrity warnings, append-only history, correction events.
- Notifications created atomically with every change; email outbox with one event key per message.

### Completed, not tested end to end here
The build sandbox cannot reach the Supabase project over the network, so everything below was built, type-checked and visually checked, but **not clicked through against the real backend**. Test these first on your laptops.
- Sign-in, sign-up, email confirmation, password reset, profile updates (the Supabase Auth calls themselves).
- Live updates across two browser sessions (Supabase Realtime). The connection indicator shows the channel's real state.
- QR scanning with a camera and from a photo; PDF label download and print.
- Seller document upload and admin viewing (private bucket); delivery proof photo upload.
- Analytics charts with real data; CSV export.
- `scripts/provision-demo.mjs` (syntax-checked; its steps mirror the passing SQL test).
- `send-shipment-emails` Edge Function (deployed; returns "not configured" until the Brevo secrets exist).

### Not available until configured (hidden or clearly marked in the app)
- Confirmation and reset emails to real users: needs Brevo SMTP in Supabase Auth (README step 2).
- Shipment emails: needs `BREVO_API_KEY` and `EMAIL_FROM` secrets (README step 3).
- Google sign-in, email OTP, Turnstile CAPTCHA: switched off until set up (README steps 4–6).

### Deliberately not built
- A geographic map. The optional map would need a tile provider and real hub coordinates; the journey rail shows route progress instead and is labelled as a schematic. Reported coordinates link to OpenStreetMap.
- SMS OTP, forecasting, optimisation, disaster recovery: outside Checkpoint 1.
