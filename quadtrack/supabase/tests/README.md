# Database workflow test

`workflow_test.sql` creates 12 temporary users (`*@quadtrack.test`), drives one shipment through
the full interstate journey acting as each role, tries forbidden actions, prints a pass/fail table,
shows what each role can read, then removes everything it created.

Run it in the Supabase SQL editor (it needs the postgres role to create auth users), on a
development project only. Afterwards, if the project has no real shipments, reset numbering with
`alter sequence public.tracking_seq restart with 1;`.

Result on 17 Dec 2026 against project `lxfhhfpekvleqooqcwca`: **21 of 21 checks passed**.
