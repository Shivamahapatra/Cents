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
- Per-bucket goal logic (max vs min): parked for later
- Stack: Next.js, Supabase (Postgres, Auth, Storage), Vercel
- Main goal feature: a balance floor. Alert when the account balance drops below ₹15,000 (configurable setting), with an amber warning above it
- Strictly two users, private, no public sign-ups

## Open questions
- Can Khanak create categories, or only Sneha? (Plans say read-only. Creating categories would need one extra permission on the categories table.)
- Does money moved to Savings/Emergency Fund leave the main account (reduce the balance), or stay in it?
- Opening balance value to start from
- What columns Khanak wants in her Excel export

## Status
Planning complete enough to start Phase 1. No code written yet.

## Build phases
See [[Build Phases]] in /LLMWiki/raw.
