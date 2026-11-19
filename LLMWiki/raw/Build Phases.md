# Build Phases

Build in order and review each phase before the next.

0. **Foundations**: git, Supabase, Vercel, env (Done)
1. **Login, roles, DB security**: auth, two roles, email allowlist, RLS, database schema ([[Security Checklist]]) (Done)
2. **Logging income and transactions**: bucket tree, transaction logging, input forms ([[Phase 2 Notes]], [[Phase 2 Manual Test Plan]]) (Done)
3. **Dashboard and balance floor**: settings, emergency reserve, [[Money Model]], [[Balance Floor]], [[Phase 3 Notes]], [[Phase 3 Manual Test Plan]] (Done)
4. **Goals and red alerts**: budget limits (`limit`) and monthly targets (`target`) from next month onwards, in-app 80% warning and glowing red breach alerts, `month_category_spend` SQL aggregation, and full JSON export support ([[Phase 4 Notes]], [[Phase 4 Manual Test Plan]]) (Done)
5. **Auditor view, notes, receipts**:
   - 5A: Auditor ledger, financial-year summary, and CA notes ([[CA Auditor Requirements]], [[Auditor Guide]], [[Phase 5A Notes]], [[Phase 5A Manual Test Plan]]) (Done)
   - 5B: Receipts and attachments: private Storage bucket `receipts`, content-based magic-byte validation, ~60s signed URLs, storage purge on delete, data rights export, and operational runbooks ([[Receipts and Attachments]], [[Phase 5B Manual Test Plan]]) (Done)
- **M2: Multi-Customer Platform**:
  - Roles updated to `'customer'` and `'auditor'`.
  - Multi-tenant architecture with composite foreign keys and PostgreSQL RLS.
  - Customer directory for auditor (`/customers`) and dedicated workspaces (`/c/[customerId]`).
  - Privacy and CA sharing controls (`share_with_ca` toggle with confirmation modal).
  - Aliases `/spending` and `/buckets`.
  - Complete eradication of `'admin'` role and terminology.
  - Documentation: [[Adding a Friend]], [[Friend Guide]], [[Auditor Guide]], [[Multi-Customer Manual Test Plan]].
6. **Export, data rights, privacy notice, backups, and go-live checks**:
   - Excel workbook export (`/export` for customers, `/c/[customerId]/export` for CA) via audited `exceljs`.
   - Formula injection defenses, 2-decimal precision, and row caps.
   - Full JSON data dump (`/export/full-data`) including marked soft-deleted records.
   - Export logging (`export_log` table) and customer visibility.
   - Plain-language privacy notice (`/privacy`) and first-login blocking agreement gate.
   - Operations & Runbooks: [[Removing a Customer]], [[Backups]], [[Go-Live Checklist]], [[Phase 6 Manual Test Plan]]. (Done)
7. **Passkey (biometric) sign-in**:
   - Evaluated in Step 0 research ([[Passkeys Decision]]).
   - Supabase passkeys currently issue `aal1` tokens and no production WebAuthn factor achieves `aal2`.
   - Deferred to preserve strict `aal2` database constraint (`app_role()`) without compromising security. (Deferred)

Related: [[Security Checklist]], [[CA Auditor Requirements]], [[Cents Decisions]], [[Adding a Friend]], [[Friend Guide]], [[Auditor Guide]], [[Multi-Customer Manual Test Plan]], [[Removing a Customer]], [[Backups]], [[Go-Live Checklist]], [[Phase 4 Notes]], [[Phase 4 Manual Test Plan]], [[Phase 6 Manual Test Plan]], [[Passkeys Decision]]
