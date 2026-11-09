# Cents: context

## What it is
Private multi-customer personal finance platform supporting individual customer accounts and one chartered accountant / auditor (Khanak).

## Folder layout
- /App: Next.js code
- /Plans: Sneha's three original plan files (general plan, customer experience, Khanak's experience)
- /LLMWiki/raw: notes and plans (Obsidian vault; .obsidian is git-ignored)

## Decisions made
- Roles: strictly `'customer'` and `'auditor'`. The term `'admin'` is completely removed across all code, types, UI text, and documentation.
- Multi-customer architecture (Phase M2):
  - Every customer has an isolated account keyed by `customer_id` (`auth.uid()`).
  - Ledgers, categories, income, transactions, ca_notes, and settings are strictly partitioned by `customer_id` with composite foreign keys.
  - CA sharing model: `customers.share_with_ca` boolean flag (default `false`).
  - Auditor access is conditional on `share_with_ca = true`. Non-shared customers are completely invisible to the auditor.
  - URL routing: Clean URLs for customers (`/`, `/income`, `/transactions`, `/spending`, `/categories`, `/buckets`, `/ledger`, `/summary`, `/notes`, `/settings`).
  - Auditor lands on `/customers` directory and accesses customer workspaces at `/c/[customerId]/...`.
- Income is logged as individual entries (date, amount, source), not a monthly total.
- Default buckets: Emergency Fund, Savings, Expenses; sub-buckets allowed under any bucket up to 3 levels deep.
- Investments is not a default; it can be added later as an option.
- Khanak cannot create categories or alter financial records.
- Stack: Next.js 16 (App Router), React 19, Supabase (Postgres, Auth, Storage), Vercel.
- All monetary values stored as bigint paise (1 INR = 100 paise).
- Balance floor alert when usable or total balance drops below a user-configurable setting.
- Strictly allowlist-based registration via `public.allowed_users`, mandatory TOTP MFA (`aal2`).
- Zero hard delete policies across all tables (strict soft delete via `deleted_at`).
- Money model resolved in Phase 3 ([[Money Model]]): Total balance = opening balance + income received (gross - TDS) - all spending.
- Savings is calculated (`income - spending`), never logged directly.
- Emergency fund is an internal reserve within the total balance. Using it is flagged `from_emergency = true`; at month-end it is automatically topped back up from the main balance.
- Usable balance = total balance - emergency reserve.
- Opening balance and tracking start month are user-configurable in Settings.
- Income has tax classification (`personal`, `business`, `unsure`, default `unsure`), aligning with transactions.
- Indian Financial Year (1 April - 31 March) in `Asia/Kolkata` time drives ledger ranges and summaries.
- Database RPC `period_totals(p_from, p_to, p_customer_id)` is the single source of truth for financial-year summary reporting.
- Database RPC `balance_summary(p_month, p_customer_id)` is the single source of truth for monthly balance and emergency fund calculations.
- Auditor has read-only access across shared records and change histories; write access is restricted solely to `ca_notes` (inserting and updating own notes).
- Customers cannot edit or delete notes written by the auditor; customers can toggle status (open/addressed/dismissed) and post replies. Hard-deletes and timestamp alterations on notes are blocked at database level.

## Open questions
- What columns Khanak wants in her Excel export (Phase 6)

## Status
Phase M2 security sweep complete and hardened (2026-11-09). Multi-customer architecture, tenant isolation, CA sharing toggle, customer clean URLs, auditor directory (`/customers`), customer audit workspaces (`/c/[customerId]`), route aliases (`/spending`, `/buckets`), and complete eradication of `'admin'` role and terminology implemented. Security sweep fixes (M-1 `getEntry` tenant scoping, M-2 `getNotesForEntry` pre-verification and scoping, L-1 `setNoteStatus` customer scoping, L-2 production CSP `'unsafe-eval'` removal, L-3 `.env.example` sanitization) verified and covered with pure unit tests. Vitest unit tests (129 passing across 8 test files), TypeScript typecheck, ESLint, and Next.js production build all pass cleanly.

## Build phases
See [[Build Phases]] in /LLMWiki/raw.

## Phase M2 (2026-11-07)
- Multi-customer data model and types: `Role = "customer" | "auditor"`. All types and schema updated with `customer_id`.
- Profile and privacy settings: `customers` table with `display_name` and `share_with_ca` toggle. Added confirmation modal when enabling CA sharing.
- Auditor customer portal (`/customers`) displaying only customers who explicitly enabled `share_with_ca`.
- Customer workspaces (`/c/[customerId]/...`) displaying persistent read-only banner, customer display name, and full ledger/summary/categories/notes audit capabilities.
- Opaque 404/not found error message (*"This customer ledger is either not shared with you or does not exist."*) returned to auditor when accessing unshared or non-existent customer UUIDs.
- Clean customer routes (`/`, `/income`, `/transactions`, `/spending`, `/categories`, `/buckets`, `/ledger`, `/summary`, `/notes`, `/settings`) with mutual redirect protections: auditor visiting clean URLs is redirected to `/customers`; customers visiting `/customers` or `/c/...` are redirected to `/`.
- Documentation created: [[Adding a Friend]], [[Friend Guide]], and [[Multi-Customer Manual Test Plan]]. Updated [[Auditor Guide]], [[Security Checklist]], [[CA Auditor Requirements]], [[Cents Overview]], [[Cents Decisions]], [[Build Phases]], and [[Cents Index]].

## Phase M2 Security Hardening (2026-11-09)
- M-1: `getEntry` updated in `App/app/actions/entries.ts` to explicitly enforce `customer_id` matching for customer sessions and validated active customer ID for auditor sessions.
- M-2: `getNotesForEntry` updated in `App/app/actions/notes.ts` to pre-verify target voucher ownership/sharing before reading notes, and filter `ca_notes` by `customer_id`. `LedgerEntry`, `LedgerView`, `NotesList`, and `NotesThread` updated to thread customer ID.
- L-1: `setNoteStatus` updated in `App/app/actions/notes.ts` to filter by `customer_id` for customer sessions.
- L-2: CSP in `App/next.config.mjs` hardened to omit `'unsafe-eval'` in production; pure helper and unit tests added in `App/lib/csp.ts` and `App/lib/csp.test.ts`.
- L-3: `App/.env.example` sanitized to generic placeholders (`https://your-project.supabase.co`) with no secrets; confirmed `App/.env.local` remains Git-ignored.
- Documentation: Updated [[Security Sweep M2]] with Resolution table.
