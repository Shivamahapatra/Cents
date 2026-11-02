# Cents: project rules (extends the global GEMINI.md)

These apply on top of the global rules. Where a global rule names Manjanium_App, use the Cents equivalents below.

## Workspace map
- App code: /App only (Next.js + Supabase + Vercel)
- Sneha's original plan files: /Plans (read-only for the agent, never edit or delete)
- Second brain / knowledge base: /LLMWiki. Route all generated artifacts, implementation plans and notes to /LLMWiki/raw as .md files, with [[Node Name]] links for concepts
- Never mix App and LLMWiki scopes

## Before any task
1. Read CLAUDE.md and context.md in this root. If context.md is missing, create it.
2. After meaningful work, update context.md (status, decisions, open questions).

## Data
- Global rule 1 applies: no fake, placeholder or simulated data unless Sneha explicitly asks.
- TEST_FIXTURES_ALLOWED: no
  (If Sneha changes this to "yes": throwaway test accounts and rows are allowed ONLY inside automated tests, clearly labelled as test data, and never in the real Supabase project. While it is "no", ask Sneha before creating any test data.)
- Never ask for, print, log or store real bank numbers, statements or card details.

## Build, test, push
1. Before finalizing any change, run a test build (npm run build) plus lint and any tests that exist. For security work, include the RLS checks.
2. Only if everything passes, git push to the remote.
3. Before the first push, run `git remote -v` and confirm with Sneha that the remote is a PRIVATE repository.

## Git hygiene
- Never modify, stage or track the .obsidian folder. It stays excluded in .gitignore.
- Never commit .env files, Supabase keys (especially service_role), exports or receipts.

## Privacy (core requirement)
- The app has exactly two users, Sneha (admin) and Khanak (auditor). No public sign-ups, ever.
- No analytics, trackers or third-party scripts.
- Every table has Row Level Security. Roles live in a database table, not in user-editable metadata.

## Reporting
- End every final response with a brief summary of tokens used and tokens pending (global rule 10).
