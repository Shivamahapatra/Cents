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

## Open questions
- Does money moved to Savings/Emergency Fund leave the main account (reduce the balance), or stay in it? (deferred to Phase 3)
- Opening balance value to start from
- What columns Khanak wants in her Excel export

## Status
Phase 2.1 complete (2026-11-03). Security upgrade from Next.js 15.1.11 to Next.js 16.4.4 Active LTS and React 19.3.1. Transitive CVEs in postcss and sharp remediated via overrides; @supabase/supabase-js upgraded to 2.118.0. Zero production vulnerabilities remain. Middleware migrated to proxy.ts per Next 16 convention. Redirect gate (/login) and security headers verified via local curl smoke test. Unit tests (vitest), typecheck, lint, and build all pass.

## Build phases
See [[Build Phases]] in /LLMWiki/raw.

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
