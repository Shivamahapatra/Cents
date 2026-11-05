# Cents: context

## What it is
Private expense tracker shared only between Sneha (admin) and Khanak (auditor, preparing for CA).

## Folder layout
- /App: Next.js code
- /Plans: Sneha's three original plan files (general plan, her experience, Khanak's experience)
- /LLMWiki/raw: notes and plans (Obsidian vault; .obsidian is git-ignored)

## Decisions made
- Income is logged as individual entries (date, amount, source), not a monthly total
- Default buckets: Emergency Fund, Savings, Expenses; sub-buckets allowed under any bucket
- Investments is not a default; it can be added later as an option (built as a one-tap action in Phase 2)
- Khanak cannot create categories (assumed and enforced)
- Savings-leaves-account question deferred to Phase 3
- Per-bucket goal logic (max vs min): parked for later
- Stack: Next.js 16 (App Router), React 19, Supabase (Postgres, Auth, Storage), Vercel
- All monetary values stored as bigint paise (1 INR = 100 paise)
- Main goal feature: a balance floor. Alert when the account balance drops below ₹15,000 (configurable setting), with an amber warning above it
- Strictly two users, private, no public sign-ups, mandatory TOTP MFA (aal2)
- Zero hard delete policies across all tables (strict soft delete via deleted_at)
- Money model resolved in Phase 3 ([[Money Model]]): Total balance = opening balance + income received (gross - TDS) - all spending.
- Savings is calculated (`income - spending`), never logged directly.
- Emergency fund is an internal reserve within the total balance. Using it is flagged `from_emergency = true`; at month-end it is automatically topped back up from the main balance.
- Usable balance = total balance - emergency reserve.
- Opening balance and tracking start month are user-configurable in Settings.
- Income has tax classification (`personal`, `business`, `unsure`, default `unsure`), aligning with transactions.
- Indian Financial Year (1 April - 31 March) in `Asia/Kolkata` time drives ledger ranges and summaries.
- Database RPC `period_totals(p_from, p_to)` is the single source of truth for financial-year summary reporting.
- Auditor has read-only access across all records and change histories; write access is restricted solely to `ca_notes` (inserting and updating own notes).
- Owner cannot edit or delete notes written by the auditor; owner can toggle status (open/resolved) and post replies. Hard-deletes and timestamp alterations on notes are blocked at database level.

## Open questions
- What columns Khanak wants in her Excel export (Phase 6)

## Status
Phase 5A complete (2026-11-05). Auditor's ledger (`/ledger`), financial-year summary (`/summary`), and voucher notes (`/notes`, `ca_notes`) implemented. Migration `00005_auditor_support.sql` integrated and committed unchanged. All summary totals derived directly from database RPC `period_totals`. 50-row paginated ledger with URL-driven filters and sanitized search. Dedicated Notes inbox and dynamic open-notes count badge. Complete read-only enforcement for Auditor role (no Add, Edit, Delete, or Quick Add buttons). Vitest unit tests (123 passing across 7 test files), TypeScript typecheck, ESLint, and Next.js production build all pass cleanly.

## Build phases
See [[Build Phases]] in /LLMWiki/raw.

## Phase 5A (2026-11-05)
- Income table updated with `tax_flag` column (`personal`, `business`, `unsure`) and index, mirroring transactions.
- Pure financial year utilities implemented in `App/lib/financialYear.ts` for Indian tax year boundary math (1 April - 31 March) in `Asia/Kolkata` timezone with 11 comprehensive unit tests.
- Ledger page (`/ledger`) uniting income and spending with 50-item pagination, URL state filters (type, range/FY, tax flag, category tree hierarchy, and search), and slide-over voucher details drawer.
- Financial-year summary page (`/summary`) backed by `period_totals` RPC, with gross/net income, spending, net savings, personal vs. business tax breakdown, category hierarchy spending, and prominent Unsure review alert deep-linking into the ledger.
- Threaded voucher notes (`ca_notes`) on income and transactions with reply threads, status toggle (open/resolved), edit/retract for author, and open notes counter badge in the navigation header.
- Dedicated Notes Inbox (`/notes`) with Open/Resolved/All filter tabs.
- Full role-based authorization: Auditor has complete read visibility across ledger, summary, categories, and settings, but no mutating controls; Owner cannot tamper with Auditor's notes.
- Documentation created: [[Phase 5A Notes]], [[Auditor Guide]], and [[Phase 5A Manual Test Plan]]. Updated [[Build Phases]], [[Cents Decisions]], and [[Cents Index]].

## Phase 1A-fix (2026-11-03)
- The first versions of 00001_initial_schema.sql and 00002_rls_policies.sql were run by mistake on an empty Supabase database (no users, no data). Sneha will wipe those objects with a teardown script before running the fixed versions.
- Both files were hardened in place (no 00003): DB-level MFA in app_role(), one admin + one auditor, email-change guard, generic audit log (also on settings), updated_at triggers, category uniqueness, goals month check, ca_notes text guard, allowed_users SELECT-only.
- Middleware and login flow already use Supabase AAL, not app_role(), so aal1 users still reach MFA enroll/verify. No code change needed.
- Tests h-k added to [[Phase 1 Security Test Plan]].

## Phase 1A-harden (2026-11-03)
- 00003_hardening.sql was added by Sneha (written and tested outside this project, not edited by the agent). It sorts after 00002. Run once, after 00001 and 00002.
- It locks the auditor's notes (owner: status only), makes created_at/created_by write-once, revokes DELETE/TRUNCATE from app roles, and adds income TDS and settings checks.
- Tests l-n added to [[Phase 1 Security Test Plan]]. .serena/ is now in .gitignore.

## Phase 2 (2026-11-03)
- Pure utilities for money (integer paise, en-IN formatting) and dates (IST month and day boundaries).
- Unit tests with Vitest covering pure functions with literal inputs (67 tests passing).
- Categories page with hierarchical tree, 3-level depth limit, sub-bucket creation, renaming, re-ordering, and archiving.
- Income & Spending pages with monthly views, TDS constraint enforcement, dynamic past suggestions, and soft-delete/restore.
- Mobile-first quick add bottom sheet (+) for rapid ~3-tap entry.
- Optimistic concurrency control via `updated_at` check and read-only history disclosure from `change_log`.
- Role-aware rendering: Auditor has strictly read-only views with no mutating controls.
- Documentation created: [[Phase 2 Notes]] and [[Phase 2 Manual Test Plan]].

## Phase 2.1 (2026-11-03)
- Next.js upgraded from 15.1.11 to 16.4.4 (Active LTS) with React 19.3.1.
- Middleware migrated to `proxy.ts` (exporting `async function proxy`) matching Next.js 16 specification.
- Linting migrated to ESLint flat config (`eslint.config.mjs`) using ESLint 9.22.0.
- Transitive CVEs in postcss and sharp resolved via exact versions and package overrides.
- Production vulnerabilities: 0 (`npm audit --omit=dev`).
- Local verification with curl confirmed 307 redirects to `/login` for unauthenticated visitors on `/`, `/income`, `/transactions`, `/categories`, and 200 OK with full CSP/security headers on `/login`.
- Documentation created: [[Dependency Security Notes]].

## Phase 3 (2026-11-04)
- Sneha provided and applied `00004_emergency_fund_and_balance.sql` on the database; committed unchanged.
- Pure utilities expanded: `parseRupeesAllowZero` allowing ₹0 for settings and buffers; `isCalculatedCategory` and calculated category filtering in `pickerOptions`.
- Unit tests expanded from 67 to 91 tests covering zero parsing, settings validation, start month normalization, and calculated category filtering.
- Settings page (`/settings`) built with optimistic locking on `updated_at`, historical entry modification warning, and role-based read-only display for Auditor.
- Dashboard (`/`) calls `supabase.rpc('balance_summary', { p_month: 'YYYY-MM-01' })` as sole source of truth (no TypeScript recalculation).
- Dashboard renders Balance Floor alerts (breach, warning, ok with icons, texts, and distance), Total and Usable Balance cards, Emergency Reserve status and progress, month-end refill notifications, and Monthly Flow & Savings breakdown. Honest empty states for unconfigured start month and pre-tracking months.
- Quick entry drawer updated with "Paid from emergency fund" checkbox and remaining reserve display; income drawer updated with gross and TDS net received accounting.
- Documentation created: [[Money Model]], [[Phase 3 Notes]], and [[Phase 3 Manual Test Plan]].
