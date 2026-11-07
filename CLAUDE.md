# Cents: agent instructions

Cents is a private personal finance tracking platform: multiple customer accounts (each with isolated ledgers, categories, and settings) and Khanak (read-only CA auditor who can review ledgers shared by customers, leave notes, and export). Read context.md for current status and decisions. Sneha's original plans are in /Plans.

## Stack
Next.js, Supabase (Postgres, Auth, Storage), Vercel (set the Vercel Root Directory to App).

## Conventions
- Currency is Indian rupees. Format with the en-IN locale (e.g. ₹1,00,000).
- Store money as exact integers in paise (or Postgres numeric), never floating-point.
- Financial year runs April to March. Filters and exports must support it.
- Soft delete only (mark rows deleted, keep history) and keep an edit history, so the auditor can trust the ledger and her notes never get orphaned.
- Mobile-first. Adding an expense should take about three taps.
- Theme: dark navy blue and black. Red alerts must also carry text and an icon (for example "₹100 over"), not colour alone.
- Receipts and attachments go in a private Storage bucket only.
- Roles: strictly `'customer'` and `'auditor'`. The word `'admin'` must never be used.

## Security non-negotiables
- Public sign-ups disabled; accounts are registered only after manual inclusion in the `allowed_users` table.
- RLS and tenant isolation (`customer_id`) on every table. Khanak: read-only on shared customer data (`share_with_ca = true`), plus INSERT and UPDATE on her own `ca_notes`.
- Non-shared customers are completely invisible to the auditor.
- Two-factor login (MFA TOTP) required for all accounts.
- Never put the service_role key in frontend code, server actions, or repo.
