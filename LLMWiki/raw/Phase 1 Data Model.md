# Phase 1 Data Model

Comprehensive schema definition for Cents database migrations. All monetary figures are stored as 64-bit integers (`bigint`) in paise (1 INR = 100 paise) to prevent floating-point calculation errors.

Related concepts: [[Build Phases]], [[Security Checklist]], [[Balance Floor]], [[CA Auditor Requirements]].

---

### Standard Ledger Columns

Every mutable financial entity implements standard audit and soft-delete columns:

- `id`: `uuid primary key default gen_random_uuid()`
- `created_at`: `timestamptz not null default now()`
- `created_by`: `uuid default auth.uid() references auth.users(id)`
- `updated_at`: `timestamptz not null default now()`
- `deleted_at`: `timestamptz` (null while active; populated on soft-delete)
- `deleted_by`: `uuid references auth.users(id)`

---

### 1. `allowed_users`

Strict whitelist controlling access to Cents.

- `id`: `uuid primary key`
- `email`: `text unique not null` (enforced lowercase)
- `role`: `text not null check (role in ('admin', 'auditor'))`
- `created_at`: `timestamptz not null default now()`
- Unique index `allowed_users_one_per_role` on `role`: exactly one admin and one auditor.
- RLS: SELECT only. The allowlist is managed only in the Supabase SQL editor, never from the app.

### 2. `categories`

Hierarchical tree structure for classifying financial flows.

- `id`: `uuid primary key`
- `parent_id`: `uuid references categories(id)` (nullable self-reference for sub-buckets)
- `name`: `text not null`
- `kind`: `text not null check (kind in ('emergency_fund', 'savings', 'expenses', 'investments', 'custom'))`
- `sort_order`: `integer not null default 0`
- Seeded defaults: `Emergency Fund`, `Savings`, `Expenses`.

### 3. `income`

Granular entry of all inflows.

- `entry_date`: `date not null default current_date`
- `amount_paise`: `bigint not null check (amount_paise > 0)`
- `source`: `text not null` (e.g. Salary, Client project, Dividend)
- `client`: `text` (optional client name)
- `invoice_number`: `text` (optional invoice reference)
- `tds_paise`: `bigint not null default 0 check (tds_paise >= 0)`
- `note`: `text`

### 4. `transactions`

Granular entry of all spending and outflows.

- `entry_date`: `date not null default current_date`
- `amount_paise`: `bigint not null check (amount_paise > 0)`
- `category_id`: `uuid not null references categories(id)`
- `note`: `text`
- `payment_method`: `text` (e.g. UPI, Card, NetBanking)
- `tax_flag`: `text not null default 'unsure' check (tax_flag in ('personal', 'business', 'unsure'))`

### 5. `goals`

Budgeting targets per category cycle (Phase 4 engine foundation).

- `category_id`: `uuid not null references categories(id)`
- `month`: `text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')` (`YYYY-MM`)
- `limit_paise`: `bigint not null check (limit_paise >= 0)`
- `goal_type`: `text not null check (goal_type in ('max', 'min'))`

### 6. `settings`

Single-row configuration for ledger parameters.

- `id`: `integer primary key default 1 check (id = 1)`
- `opening_balance_paise`: `bigint not null default 0`
- `balance_floor_paise`: `bigint not null default 1500000` (₹15,000 threshold for [[Balance Floor]])
- `warning_buffer_paise`: `bigint not null default 500000` (₹5,000 amber alert zone)
- `updated_at`: `timestamptz not null default now()`
- `updated_by`: `uuid references auth.users(id)`

### 7. `ca_notes`

Auditor commentary and owner replies attached to transactions or income entries.

- `transaction_id`: `uuid references transactions(id)` (mutually exclusive with `income_id`)
- `income_id`: `uuid references income(id)` (mutually exclusive with `transaction_id`)
- `body`: `text not null`
- `status`: `text not null default 'open' check (status in ('open', 'resolved'))`
- `author_id`: `uuid not null default auth.uid() references auth.users(id)`
- `parent_note_id`: `uuid references ca_notes(id)` (for threaded replies)

### 8. `attachments`

Metadata for receipts and GST bills stored in private Supabase Storage buckets.

- `transaction_id`: `uuid references transactions(id)`
- `income_id`: `uuid references income(id)`
- `storage_path`: `text not null`
- `file_name`: `text not null`

### 9. `change_log`

Immutable audit log automatically populated by PostgreSQL triggers on every insert and update.

- `id`: `uuid primary key default gen_random_uuid()`
- `table_name`: `text not null`
- `row_id`: `text not null` (text so integer-id tables such as `settings` can be logged)
- `action`: `text not null check (action in ('INSERT', 'UPDATE', 'SOFT_DELETE'))`
- `old_row`: `jsonb`
- `new_row`: `jsonb`
- `actor_id`: `uuid references auth.users(id)`
- `at`: `timestamptz not null default now()`

---

### Phase 1A-fix hardening

- **`app_role()`** returns null unless the JWT has `aal = 'aal2'`, so the database itself requires MFA (security definer, fixed search_path). Middleware does not depend on it.
- **Email guard**: BEFORE UPDATE OF email trigger on `auth.users` raises if the email changes.
- **`log_ledger_change()`** is generic (uses `to_jsonb(NEW/OLD)`); actor prefers `auth.uid()`. Also attached to settings.
- **`set_updated_at()`** BEFORE UPDATE trigger on every table with updated_at.
- **`categories`**: unique index on (coalesce(parent_id, zero-uuid), lower(name)) where deleted_at is null.
- **`ca_notes`**: trigger stops the owner rewriting the auditor's body or author_id; status changes and replies remain allowed.

---

### Phase 1A-harden (00003_hardening.sql)

Run after 00001 and 00002, once only. Written and tested outside this project; see [[Security Checklist]].

- **`ca_notes`**: nobody can change `author_id`, `transaction_id`, `income_id`, `parent_note_id` or `created_at`. The owner can change **only the status** of the auditor's notes: no text edits, no soft-delete or hiding (`body`, `deleted_at`, `deleted_by` are locked). Replaces the version of `guard_ca_notes_text()` in 00001.
- **Write-once fields**: `created_at` and `created_by` cannot be changed on `categories`, `income`, `transactions`, `goals` and `attachments` (`guard_created_fields()` trigger).
- **Privileges**: `DELETE` and `TRUNCATE` are revoked from the app roles on every public table (RLS does not cover TRUNCATE). `anon` has all privileges revoked. `INSERT`/`UPDATE` on `change_log` and `allowed_users` are revoked from `authenticated`. Default privileges are set the same way for tables created in later phases.
- **New check constraints**: `income_tds_not_more_than_amount` (`tds_paise <= amount_paise`) and `settings_floor_and_buffer_not_negative` (floor and buffer >= 0).
