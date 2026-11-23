# Security Checklist

Goal: zero data leakage, strict multi-customer tenant isolation, and controlled CA auditor access.

## Access & Authentication
- [x] Public sign-ups disabled in Supabase Auth (allowlist gate enforced).
- [x] `public.allowed_users` table controls registration and login access.
- [x] Roles stored in a database table (`allowed_users`), never in client-editable user metadata.
- [x] Two roles supported: `'customer'` (multi-tenant) and `'auditor'` (Khanak).
- [x] Multi-Factor Authentication (MFA / TOTP) enforced for all routes except `/login` and `/auth/*`.
- [x] Session verification checks both `aal2` (MFA level 2) and `allowed_users` enrollment.

## Tenant Isolation & Authorization
- [x] Row Level Security (RLS) enabled and forced on every table.
- [x] Every ledger table (`categories`, `income`, `transactions`, `goals`, `ca_notes`, `settings`, `attachments`) has `customer_id` referencing `customers(id)`.
- [x] Foreign keys use composite constraints `(id, customer_id)` to ensure entries cannot cross customer boundaries.
- [x] Customers can only read, insert, and update their own records.
- [x] Hard deletion disabled; soft delete via `deleted_at` everywhere.
- [x] Bucket goals enforced from next month onwards (`Asia/Kolkata`) via database trigger `guard_goal_rules()`; past and current month goal rows cannot be rewritten, and goals cannot target calculated categories (`savings`, `emergency_fund`).
- [x] `month_category_spend` RPC is `SECURITY INVOKER` so PostgreSQL RLS strictly isolates category totals per customer and shared-only auditor access.
- [x] Auditor (`Khanak`) has read-only access to a customer's ledger ONLY when that customer's `share_with_ca = true`.
- [x] Unshared customers return identical opaque 404/not found responses to the auditor (*"This customer ledger is either not shared with you or does not exist."*).
- [x] Auditor can only insert and update her own `ca_notes`; cannot modify customer financial records.
- [x] Customers can reply to CA notes and adjust status (`open` -> `addressed`), but cannot edit or delete the auditor's text.

## Infrastructure & Secrets
- [x] `service_role` key isolated solely in server-only `App/lib/supabase/admin.ts` (`import "server-only"`), set only in Vercel Production as a Sensitive variable, never exposed to frontend code, `.env.local`, logs, errors, or Git history, and verified by `serviceRoleGuard.test.ts`.
- [x] Owner friend management (`/friends`) gated by server-rechecked `aal2` + DB `public.is_owner()`, rate-limited, logged to append-only `public.owner_actions`, and `is_owner` mutations blocked for all API roles by `guard_allowed_users_owner()`.
- [x] Private GitHub repository; `.env`, `.env.local` strictly ignored.
- [x] `.obsidian` UI cache strictly excluded from Git.
- [x] No third-party trackers, external fonts, or analytics scripts.
- [x] Security headers enforced: CSP, X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy strict-origin-when-cross-origin.

## Export & Privacy Hygiene (Phase 6)
- [x] Formula injection defenses: all text cells prefixed with `'` when starting with `=`, `+`, `-`, `@`, `\t`, `\r`.
- [x] Integer paise math with exact 2-decimal conversion to prevent floating point inaccuracies.
- [x] Export limits enforced (10,000 rows max per sheet) to prevent server memory exhaustion.
- [x] Export logging: every export is logged with caller identity, period, and row counts; customer can audit their history.
- [x] Plain-language privacy notice (`/privacy`) with blocking acknowledgement gate on first customer login.
- [x] Customer data destruction and wipe procedures documented with SQL scripts ([[Removing a Customer]]).
- [x] Weekly encrypted manual backup procedure documented ([[Backups]]).
- [x] Go-live operational readiness checklist ([[Go-Live Checklist]]).

## Biometric & Passkey Policy (Phase 7)
- [x] Passkey research completed: Supabase Auth passkey sign-in currently issues `aal1` sessions only; production WebAuthn MFA does not issue `aal2`.
- [x] Evaluated and deferred to uphold strict non-negotiable `aal2` access gate and database `app_role()` enforcement without weakening security ([[Passkeys Decision]]).
- [x] Biometric convenience option documented for password managers in [[Friend Guide]].

## Receipts & Attachments Security (Phase 5B)
- [x] Private Storage bucket `receipts` (`public = false`) with 10MB file size limit and MIME restrictions.
- [x] Content-based magic-byte validation on uploads (JPEG, PNG, WebP, PDF) to prevent MIME spoofing.
- [x] Filename sanitization against path traversal (`..`, `/`, `\`), control characters, and special symbols.
- [x] Row Level Security on `storage.objects`: customers can only insert, select, update, and delete in `<customer_id>/`; auditor can only select when `ca_can_view(customer_id) = true`; anonymous users get zero access.
- [x] Short-lived (~60-second) signed URLs for viewing/downloading; storage URLs are never public or permanent.
- [x] Deleting an attachment deletes the physical binary file from storage as well as soft-deleting the database row.
- [x] Data rights: full JSON export includes attachment metadata and active download links; customer removal runbooks purge storage objects.

See also: [[Adding a Friend]], [[Friend Guide]], [[Auditor Guide]], [[Multi-Customer Manual Test Plan]], [[Removing a Customer]], [[Backups]], [[Go-Live Checklist]], [[Phase 4 Notes]], [[Phase 4 Manual Test Plan]], [[Phase 6 Manual Test Plan]], [[Passkeys Decision]], [[Receipts and Attachments]], [[Phase 5B Manual Test Plan]].
