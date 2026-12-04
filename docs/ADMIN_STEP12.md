# Admin Step 12 — Immutable Payment Receipts

## What this adds

- `/admin/receipts/new` creates branded booking confirmations and payment
  receipts for the website service catalog or a saved service, vehicle, or
  booking request.
- `/admin/receipts` provides admin-only history search by customer, phone,
  receipt number, booking reference, and Bangladesh-local date.
- `/admin/receipts/[id]` shows the frozen receipt snapshot and print layout.
  The PDF button opens the browser print dialog; choose **Save as PDF** there.
- Each source booking can have multiple immutable transaction receipts. Every
  later receipt records the previous paid total, current payment, cumulative
  paid amount, and remaining due. The source total is fixed after its first
  receipt.
- Customer and service details are re-read from the source record on the
  server. Amounts are parsed in paisa, then validated and accumulated under a
  database transaction lock.
- Receipts use a server-issued sequence ID and verification reference. A
  unique idempotency key makes repeated submissions safe. Receipt rows cannot
  be updated or deleted and never cascade with request edits.
- RLS and table grants limit receipt reads to admins; the only authenticated
  write path is the admin-gated database function. No public endpoint or
  customer-facing query exposes receipt payment information.

## Database setup

Apply both migrations in order:

1. `supabase/migrations/20261203100000_admin_payment_receipts.sql`
2. `supabase/migrations/20261203110000_receipt_payment_transactions.sql`

The second migration is additive: it backfills the new transaction fields on
existing receipts, preserves their IDs and snapshots, removes the one-receipt
per-source limit, and adds the atomic admin-only transaction RPC. Existing
request, booking, and financial-ledger tables are unchanged.

## Admin workflow

The main service-request, tutor-request, vehicle-request, and vehicle-booking
queues link to the generator with their source ID. Customer, service, reference,
and available booking details are prefilled. The form shows previous payments;
the first receipt captures the service total and later receipts keep that total
fixed. The admin enters the current transaction amount and optional payment
method/reference. The remaining due is shown immediately and recomputed under a
database transaction lock.

The browser print dialog is the PDF mechanism currently used so the same
Bangla-font-enabled document is used for both screen and print. Selecting
**Save as PDF** saves an A4 document; a standalone PDF file is not generated
server-side.
