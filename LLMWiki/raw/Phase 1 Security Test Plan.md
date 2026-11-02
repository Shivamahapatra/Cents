# Phase 1 Security Test Plan

Manual verification protocol to be executed during Phase 1B testing once Supabase project credentials are configured.

Reference guidelines: [[Security Checklist]], [[Build Phases]], [[CA Auditor Requirements]].

---

### Test Suite A: Allowlist Enforcement & Registration Guard
- **Objective**: Ensure that only Sneha (admin) and Khanak (auditor) can possess auth accounts, and no third account can ever be registered.
- **Steps**:
  1. Attempt to register a third email in Supabase Auth (e.g. `intruder@example.com`).
  2. Verify that the database trigger `on_auth_user_created_guard` raises an exception and aborts account creation.
  3. Verify that only pre-registered emails in `allowed_users` succeed.
- **Expected Result**: Any email not in `allowed_users` is rejected at the database level, regardless of auth configuration.

---

### Test Suite B: Route Protection & Unauthenticated Access
- **Objective**: Confirm unauthenticated visitors cannot access any portion of the app.
- **Steps**:
  1. Open an incognito browser window.
  2. Navigate directly to `/`, `/change-password`, `/mfa/verify`, and `/mfa/enroll`.
- **Expected Result**: Next.js middleware intercepts every request and redirects immediately to `/login`. No dashboard UI or layout elements are leaked.

---

### Test Suite C: Admin Permissions (Sneha)
- **Objective**: Verify full administrative read/write access.
- **Steps**:
  1. Log in as Sneha.
  2. Perform `SELECT`, `INSERT`, and `UPDATE` on `categories`, `income`, `transactions`, `goals`, `settings`, and `attachments`.
  3. Respond to a CA note and update its status (`open` -> `resolved`).
- **Expected Result**: All CRUD operations (except hard DELETE) succeed.

---

### Test Suite D: Auditor Permissions (Khanak)
- **Objective**: Verify read-only access across the entire ledger, with insert/update strictly limited to `ca_notes`.
- **Steps**:
  1. Log in as Khanak.
  2. Attempt `SELECT` on all ledger tables (`categories`, `income`, `transactions`, `goals`, `settings`, `attachments`, `change_log`). Verify data is readable.
  3. Attempt `INSERT` into `categories`, `income`, or `transactions`. Verify RLS denies access.
  4. Attempt `UPDATE` on any income or transaction record. Verify RLS denies access.
  5. Attempt `INSERT` into `ca_notes` with `author_id = khanak_uuid`. Verify note creation succeeds.
  6. Attempt `UPDATE` on her own `ca_notes` record. Verify update succeeds.
  7. Attempt `UPDATE` on notes authored by another user. Verify RLS denies access.
- **Expected Result**: Auditor can inspect everything and manage her own notes, but cannot alter financial ledger state.

---

### Test Suite E: Strict Soft-Delete Enforcement
- **Objective**: Confirm hard deletion is impossible for any user on any ledger table.
- **Steps**:
  1. As Admin, attempt a SQL `DELETE FROM income WHERE id = ...` or `DELETE FROM transactions WHERE id = ...`.
  2. Attempt a SQL `DELETE` from client API.
- **Expected Result**: The database rejects the operation with an RLS violation because zero `DELETE` policies exist on any table. Deletions must be performed as soft-deletes via `UPDATE ... SET deleted_at = now(), deleted_by = auth.uid()`.

---

### Test Suite F: Tamper-Proof Audit Change Log
- **Objective**: Ensure all ledger mutations are logged automatically and the log is immutable.
- **Steps**:
  1. Insert a transaction; inspect `change_log` to verify an `INSERT` entry was generated with the full `new_row` snapshot.
  2. Update a transaction (e.g. set `deleted_at`); verify an `UPDATE` / `SOFT_DELETE` entry was created with `old_row` and `new_row`.
  3. Attempt a direct `INSERT`, `UPDATE`, or `DELETE` on `change_log` as Admin or Auditor.
- **Expected Result**: Direct modifications to `change_log` fail with an RLS violation. Entries are only writable by the `SECURITY DEFINER` trigger.

---

### Test Suite G: Mandatory Multi-Factor Authentication (MFA)
- **Objective**: Ensure neither user can access the app without completing TOTP second factor.
- **Steps**:
  1. Log in with email and password (session assurance level `aal1`).
  2. Before verifying TOTP code, attempt to browse to `/` or any internal route.
  3. Confirm middleware redirects to `/mfa/verify` (or `/mfa/enroll` if not enrolled).
  4. Provide valid 6-digit TOTP code; verify assurance level upgrades to `aal2` and dashboard opens.
- **Expected Result**: App shell is blocked until AAL2 is verified.
