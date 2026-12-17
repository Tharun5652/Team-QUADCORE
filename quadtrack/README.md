# QUADTRACK

**Every Shipment. Every Moment. Under Control.**

Real-time paper shipment tracking for *EXCEPTIONS 2026 — Branch Wars*, Path 4 (The Dunder Mifflin Supply Chain Disaster), **Checkpoint 1: The Shipment Tracker**.
Built by **Team QUADCORE**: Tharun, Yashwanth, Arpitha and Chaitra.

One React app, seven securely separated roles, a database-enforced shipment state machine, live updates over Supabase Realtime, QR labels, and a chain-of-custody record called the **QUADTRACK Shipment Passport**.

---

## Run it locally

Needs Node.js 20.19+ (or 22.12+).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build into dist/
```

`.env.local` is already filled in for the team's Supabase project (`lxfhhfpekvleqooqcwca`, Mumbai). For another project, copy `.env.example` to `.env.local` and fill in the two public values.

To demo on phones on the same Wi-Fi, run `npm run dev` (it listens on your network address), open `http://<laptop-ip>:5173` on the phone, and set `VITE_TRACKING_BASE_URL=http://<laptop-ip>:5173/track` so printed QR codes open on the phones. Camera scanning needs HTTPS or `localhost`; on plain HTTP over Wi-Fi, use **Photo** or **Type ID** (both are built in).

## Database

The schema is already applied to the team project. For a fresh project, apply the files in `supabase/migrations/` **in order**, either:

- Supabase Dashboard → SQL Editor → paste and run each file, oldest first, or
- Supabase CLI: `npx supabase link --project-ref <ref>` then `npx supabase db push`.

| Migration | What it contains |
| --- | --- |
| `…01_core_schema` | Enums, 17 tables (route legs double as the assignment table), constraints (tracking ID format, positive quantities, valid PIN/GSTIN), indexes, append-only triggers |
| `…02_auth_roles` | Role helpers, sign-up trigger (staff roles can never be self-assigned), verified-email customer linking, server-only `bootstrap_super_admin` |
| `…03_rls` | Row Level Security on every table: ownership, assignment and hub responsibility |
| `…04_workflow` | `create_shipment`, the `shipment_action` state machine, admin functions, notifications and the email outbox, all atomic |
| `…05_storage_realtime_seed` | Function grants, private storage buckets and policies, Realtime publication, settings, four **demonstration** hubs |
| `…06_fk_on_delete` | Reviewer/assigner references clear themselves when an account is deleted |

`supabase/tests/workflow_test.sql` drives a shipment through the full interstate journey as every role and tries 11 forbidden actions (see *Test results*).

## Demo accounts

Accounts are never hard-coded. Create them with the provisioning script, from your own terminal, with a password you choose and share privately with the team:

```bash
SUPABASE_URL=https://lxfhhfpekvleqooqcwca.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=<Project Settings → API → service_role (secret)> \
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_G6tpsuIR8bzAZpABLbdldw_vKEgQePN \
DEMO_PASSWORD='<12+ chars, upper, lower, digit>' \
CONFIRM_PROJECT=lxfhhfpekvleqooqcwca \
npm run provision:demo
```

It creates confirmed accounts for `superadmin@`, `admin@`, `coordinator@`, `seller@`, `hub@`, `hub2@`, `driver@`, `driver2@`, `driver3@` and `customer@quadtrack.example`. It promotes the Super Admin through the server-only bootstrap function, then **signs in as each person** and sets everything up through the same functions the app uses: roles, hub operators, approvals, and three sample shipments (one in transit between two hubs, one local, one pending). Every record it creates is labelled as a demonstration record. Never paste the service-role key into the app or commit it.

**The Super Admin, any other time:** create the account normally, then run in the SQL Editor:
`select public.bootstrap_super_admin('person@example.com');` (it cannot be called from the browser).

## Manual configuration still required

These are dashboard settings no code can set from here. Do 1 and 2 before the demo.

1. **Authentication → URL Configuration.** Site URL `http://localhost:5173`; add redirect URLs `http://localhost:5173/**` and `http://<laptop-ip>:5173/**`. Without these, email links and Google sign-in return to the wrong place.
2. **Email for sign-up and password reset (Brevo SMTP).** Supabase's built-in mailer only delivers to the project team's own addresses and is heavily rate-limited, so new users will not receive confirmation emails until custom SMTP is set. In Brevo → SMTP & API, create an SMTP key, then in Supabase → Authentication → Emails → SMTP Settings enter host `smtp-relay.brevo.com`, port `587`, your Brevo login and SMTP key, and a sender address verified in Brevo. Until then, use the provisioned demo accounts (they are pre-confirmed).
3. **Shipment emails.** Supabase → Edge Functions → Secrets: `BREVO_API_KEY`, `EMAIL_FROM` (a Brevo-verified sender), optionally `EMAIL_FROM_NAME` and `PUBLIC_APP_URL` (only when the app is reachable by recipients; without it, emails carry no link). Then Admin → *Email delivery* → **Send queued emails**. The function `send-shipment-emails` is already deployed.
4. **Google sign-in (optional).** Create an OAuth client in Google Cloud with the redirect `https://lxfhhfpekvleqooqcwca.supabase.co/auth/v1/callback`, enter it in Supabase → Authentication → Providers → Google, then set `VITE_ENABLE_GOOGLE_AUTH=true`. The button stays hidden until you do.
5. **Email OTP (optional).** Needs step 2. Edit the *Magic Link* template to include `{{ .Token }}`, then set `VITE_ENABLE_EMAIL_OTP=true`.
6. **Turnstile CAPTCHA (optional).** Add the secret in Supabase → Authentication → Bot and Abuse Protection, and the site key in `VITE_TURNSTILE_SITE_KEY`. Leave both unset to keep it off.
7. **Leaked password protection.** Supabase → Authentication → Policies → turn on (flagged by the security advisor).

## How it works

### Roles
| Role | Home | Can do |
| --- | --- | --- |
| Super Admin | `/super` | Everything an Admin can, plus grant/remove Admin and change application settings. Provisioned only on the server. |
| Admin | `/admin` | Verify sellers and partners, assign roles (not Admin), suspend accounts, manage hubs, monitor every shipment, email outbox, audit log |
| Coordinator | `/coordinator` | Approve/reject requests, plan routes (direct, one hub, interstate), assign partners per leg, schedule pickup, resolve issues, add corrections |
| Seller | `/seller` | Apply (4-step form), upload documents, create shipments once approved, download labels, track |
| Hub Operator | `/hub` | Sees only shipments routed through their hub; receives and dispatches with a package count and condition check |
| Delivery Partner | `/delivery` | One role, three leg types (pickup, interstate, last mile); accept, pick up, transit updates, location, delay, deliver with proof |
| Customer | `/customer` | Sees only shipments addressed to their **verified** email; confirms receipt; reports problems |

Public sign-up offers only Customer, Seller and Delivery Partner. A request for any other role in the sign-up data is ignored by the database.

### Shipment state machine
`pending_approval → approved → pickup_scheduled → picked_up → at_origin_hub → dispatched → in_transit → at_destination_hub → out_for_delivery → awaiting_receipt_confirmation → delivered` (also `rejected` and `cancelled`).
The route decides which states apply: a **direct** local delivery goes `picked_up → out_for_delivery`; a **one-hub** route skips the interstate states. *Delayed* is a flag rather than a state, so a delay never hides where the shipment really is. Every transition is checked in `shipment_action` against the caller's role, assignment, hub and the current state. The app passes the state it expects, so a second scan of the same step is refused rather than repeated.

### Shipment Passport and integrity
Each handover writes a custody record (from, to, place, time, count, condition, status, recorded by, notes, proof). A count that differs from the expected package count, or a condition other than good, marks the shipment, adds an *integrity warning* event and alerts coordinators. Tracking events, custody records and audit logs are append-only at the database level; corrections are new events. The timeline has a **Replay journey** button.

### Real time
One Realtime channel per signed-in user listens to shipments, events, custody, legs, notifications and verifications; RLS decides which rows reach which browser. The top bar shows the channel's real state (Live / Connecting / Reconnecting / Offline / Connection lost with Retry) and the last sync time. After a reconnect, every open view refetches once.

### QR labels
The QR code holds only `VITE_TRACKING_BASE_URL/QT-YYYY-NNNN`: no addresses, phone numbers or emails. Opening it still requires sign-in, and only people allowed to see that shipment get past the lookup. Scanning only *identifies* a shipment; every handover is a separate, deliberate slide-to-confirm after counting the packages. Labels are 4 × 6 inch PDFs (jsPDF), with a PNG QR download and a print option.

### Location
Partners describe their location in words and may attach their device position with an explicit button press (browser permission prompt). Each report is labelled with its source ("reported by hand", "shared from partner's device", "hub scan"). There is no simulated GPS. The journey rail is a schematic of the route's stations, not a map.

## Project structure
```
src/
  components/liquid-glass/   Liquid Glass UI kit, unmodified (MIT, © Bilal Abdullah Gürşen; LICENSE inside)
  components/layout/         App shell, navigation
  components/shipments/      Journey rail, timeline, passport, scanner, shipment table
  components/ui.tsx          Shared fields, panels, figures, status pills
  features/auth|admin|sellers|coordinators|hubs|delivery|customers|tracking|notifications
  hooks/                     Auth, Realtime (live queries), data, theme
  services/api.ts            Wrappers over the database functions
  lib/                       Config, Supabase client, status model, labels, formatting
  types/                     Generated database types and app types
supabase/migrations          SQL migrations (applied)
supabase/functions           send-shipment-emails (deployed)
supabase/tests               Workflow test script
scripts/provision-demo.mjs   Demo account provisioning (service role, local only)
```

## Third-party code
- **Liquid Glass UI** (MIT) by Bilal Abdullah Gürşen, copied byte for byte from `github.com/bilalgursen/liquid-glass` (`src/components/liquid-glass/`), with its LICENSE. The registry site `liquidglass.onemorethink.dev` was not reachable from the build environment, so the files come from the same project's GitHub source, as its own docs allow. Check with the organisers that third-party component libraries are permitted.
- Hugeicons free set, Recharts, jsPDF, qrcode, jsQR, Supabase JS, React Router, Archivo (OFL) via Fontsource.

## Scope
Checkpoint 1 only. No forecasting, optimisation, disaster recovery or unrevealed checkpoint features. Modules are separated so later checkpoints can add features without rebuilding.
