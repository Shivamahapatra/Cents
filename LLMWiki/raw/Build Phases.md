# Build Phases

Build in order and review each phase before the next.

0. **Foundations**: git, Supabase, Vercel, env (Done)
1. **Login, roles, DB security**: auth, two roles, email allowlist, RLS, database schema ([[Security Checklist]]) (Done)
2. **Logging income and transactions**: bucket tree, transaction logging, input forms ([[Phase 2 Notes]], [[Phase 2 Manual Test Plan]]) (Complete, awaiting manual verification)
3. **Dashboard and balance floor**: settings, emergency reserve, [[Money Model]], [[Balance Floor]], [[Phase 3 Notes]], [[Phase 3 Manual Test Plan]] (Complete, awaiting manual verification)
4. **Goals and red alerts**: budget limits and notifications
5. **Auditor view, notes, receipts**:
   - 5A: Auditor ledger, financial-year summary, and CA notes ([[CA Auditor Requirements]], [[Auditor Guide]], [[Phase 5A Notes]], [[Phase 5A Manual Test Plan]]) (Complete, awaiting manual verification)
   - 5B: Receipts and attachments (Private Storage bucket)
6. **Export, PWA, backups, final security pass**: Excel export, mobile PWA, backups, end-to-end security review

Related: [[Security Checklist]], [[CA Auditor Requirements]], [[Cents Decisions]], [[Phase 2 Notes]], [[Phase 3 Notes]], [[Phase 5A Notes]], [[Auditor Guide]], [[Money Model]]
