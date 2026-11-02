# Cents: agent instructions

Cents is a private, two-person expense tracker: Sneha (owner, full access) and Khanak (CA aspirant, read-only auditor who can leave notes and export). Read context.md for current status and decisions. Sneha's original plans are in /Plans.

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

## Security non-negotiables
- Public sign-ups disabled; the two accounts are created manually and matched against an email allowlist table.
- RLS on every table. Khanak: read-only on everything, except INSERT on ca_notes (and updating her own notes).
- Two-factor login for both accounts.
- Never put the service_role key in frontend code.
