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



---

### Test Suite H-K: Database hardening (SQL editor scripts)

Run each script in the Supabase SQL editor. Everything runs inside `BEGIN ... ROLLBACK`, so nothing is saved. Replace every `<PLACEHOLDER>` yourself; these are values only you have.

**(h) Password-only (aal1) session reads nothing** - expected: 0 rows
```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<USER_UUID>","email":"<EMAIL>","aal":"aal1"}';
select count(*) from public.categories;       -- expect 0
select public.app_role();                     -- expect null
rollback;
```

**(i) Owner cannot edit the auditor's note text** - expected: exception
```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<ADMIN_UUID>","email":"<ADMIN_EMAIL>","aal":"aal2"}';
update public.ca_notes set body = 'rewritten' where id = '<AUDITOR_NOTE_UUID>';  -- expect error
rollback;
```

**(j) Email change is rejected** - expected: exception
```sql
begin;
update auth.users set email = '<NEW_EMAIL>' where id = '<USER_UUID>';  -- expect error
rollback;
```

**(k) A second admin cannot be added** - expected: unique violation
```sql
begin;
insert into public.allowed_users (email, role) values ('<ANY_EMAIL>', 'admin');  -- expect error
rollback;
```

Also: as an aal2 admin, `insert`/`update` on `allowed_users` must fail (no such policies). See [[Security Checklist]] and [[Phase 1 Data Model]].


---

### Test Suite L-N: Hardening (00003) SQL editor scripts

Same style as h-k: everything runs inside `BEGIN ... ROLLBACK` so nothing is saved. Replace every `<PLACEHOLDER>` yourself. See [[Phase 1 Data Model]] and [[Security Checklist]].

**(l) Owner cannot soft-delete or edit the auditor's note** - expected: exception on both
```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<ADMIN_UUID>","email":"<ADMIN_EMAIL>","aal":"aal2"}';
update public.ca_notes set deleted_at = now(), deleted_by = '<ADMIN_UUID>' where id = '<AUDITOR_NOTE_UUID>';  -- expect error
update public.ca_notes set body = 'rewritten' where id = '<AUDITOR_NOTE_UUID>';                                -- expect error
update public.ca_notes set status = 'resolved' where id = '<AUDITOR_NOTE_UUID>';                              -- expect success (status only)
rollback;
```

**(m) Re-dating a note or transaction fails** - expected: exception on each
```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<ADMIN_UUID>","email":"<ADMIN_EMAIL>","aal":"aal2"}';
update public.transactions set created_at = now() - interval '30 days' where id = '<TRANSACTION_UUID>';  -- expect error
update public.ca_notes set created_at = now() - interval '30 days' where id = '<NOTE_UUID>';             -- expect error
rollback;
```

**(n) Hard DELETE or TRUNCATE is refused** - expected: "permission denied"
```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<USER_UUID>","email":"<EMAIL>","aal":"aal2"}';
delete from public.transactions where id = '<TRANSACTION_UUID>';  -- expect: permission denied for table transactions
truncate public.transactions;                                      -- expect: permission denied for table transactions
rollback;
```
