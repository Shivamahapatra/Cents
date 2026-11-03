# Cents: context

## What it is
Private expense tracker shared only between Sneha (admin) and Khanak (auditor, preparing for CA).

## Folder layout
- /App: Next.js code (not started yet)
- /Plans: Sneha's three original plan files (general plan, her experience, Khanak's experience)
- /LLMWiki/raw: notes and plans (Obsidian vault; .obsidian is git-ignored)

## Decisions made
- Income is logged as individual entries (date, amount, source), not a monthly total
- Default buckets: Emergency Fund, Savings, Expenses; sub-buckets allowed under any bucket
- Investments is not a default; it can be added later as an option
- Khanak cannot create categories (assumed)
- Savings-leaves-account question deferred to Phase 3
- Per-bucket goal logic (max vs min): parked for later
- Stack: Next.js (App Router), Supabase (Postgres, Auth, Storage), Vercel
- All monetary values stored as bigint paise (1 INR = 100 paise)
- Main goal feature: a balance floor. Alert when the account balance drops below ₹15,000 (configurable setting), with an amber warning above it
- Strictly two users, private, no public sign-ups, mandatory TOTP MFA (aal2)
- Zero hard delete policies across all tables (strict soft delete via deleted_at)

## Open questions
- Does money moved to Savings/Emergency Fund leave the main account (reduce the balance), or stay in it? (deferred to Phase 3)
- Opening balance value to start from
- What columns Khanak wants in her Excel export

## Status
Phase 1A complete (2026-11-02). Application foundation, auth shell, MFA flow, security headers, database migrations (SQL files), data model, and security test plan complete. Test build (`npm run build`), lint, and typecheck all passed with zero errors. Ready for Phase 1B.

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
