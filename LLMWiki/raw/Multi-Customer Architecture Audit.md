
# Multi-Customer Architecture Audit & Security Review (Phase 0)

Second comprehensive architectural review, security analysis, and data-integrity specification for transitioning Cents from a closed two-node system ([[Sneha]] as owner and [[Khanak]] as auditor) into a multi-customer platform.

Reference guidelines: [[Security Checklist]], [[Build Phases]], [[CA Auditor Requirements]], [[Money Model]], [[Phase 1 Data Model]], [[Phase 5A Notes]].

---


## 1. Confirmed Product & Architectural Requirements


1. **One CA Account ([[Khanak]])**:
   - Khanak has her own login and credentials.
   - She can access every customer's financial records across the platform.
   - Read-only on all financial data: income, transactions, categories, goals, settings, balance summaries, ledgers, change logs, and attachments.
   - She can create CA remarks, queries, and threaded replies across all customer vouchers.
   - She must never directly create, modify, or delete customer financial data.
2. **Multiple Customer Accounts**:
   - Each customer has an individual login and isolated tenancy.
   - Each customer manages their own income, transactions, categories, goals, settings, and receipts.
   - Complete tenant isolation: Customers can never read, modify, or infer another customer's data or custom category names.
   - Customers can view CA notes attached to their own records and respond according to the existing notes workflow.
   - Customers cannot modify or soft-delete CA-authored remarks.
3. **Preservation of Existing Data & History**:
   - Sneha's existing account and all historical records (income, transactions, categories, settings, change log) are preserved as Customer 1.
   - Khanak's existing identity and all her written notes are preserved intact.
   - Strict no-hard-delete policy is maintained.
4. **No Automatic Data Entry**:
   - Manually entered financial ledger remains strictly preserved; no automated scraping, bank feeds, or OCR entry.

---


## 2. Table-by-Table Customer & CA Permission Matrix

In accordance with global security non-negotiables, **zero hard DELETE or TRUNCATE permissions** are granted to any authenticated user on any table (`REVOKE DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM authenticated;`). Soft-deletes via `deleted_at = now(), deleted_by = auth.uid()` are strictly enforced.

| Table Name | Customer SELECT | Customer INSERT | Customer UPDATE | Customer DELETE | CA (Khanak) SELECT | CA INSERT | CA UPDATE | CA DELETE | Notes / Integrity Constraints |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `customers` | **Own only** | ❌ No | ❌ No | ❌ No | **All** | ❌ No | ❌ No | ❌ No | Tenant root; managed by platform provisioning. |
| `allowed_users` | **Own only** | ❌ No | ❌ No | ❌ No | **All** | ❌ No | ❌ No | ❌ No | Strict allowlist; pre-approved emails and `auth.uid()` mappings. |
| `categories` | **Own only** | **Own only** | **Own only** | ❌ No | **All** | ❌ No | ❌ No | ❌ No | Customer cannot archive default buckets (`isDefaultBucket`). |
| `income` | **Own only** | **Own only** | **Own only** | ❌ No | **All** | ❌ No | ❌ No | ❌ No | `created_at` and `created_by` are write-once. |
| `transactions` | **Own only** | **Own only** | **Own only** | ❌ No | **All** | ❌ No | ❌ No | ❌ No | Must reference category of same customer. `created_at` write-once. |
| `goals` | **Own only** | **Own only** | **Own only** | ❌ No | **All** | ❌ No | ❌ No | ❌ No | Category target must belong to same customer. |
| `settings` | **Own only** | ❌ No | **Own only** | ❌ No | **All** | ❌ No | ❌ No | ❌ No | Seeded during customer creation; 1 row per customer. |
| `ca_notes` | **Own only** | **Own only** | **Own / Status** | ❌ No | **All** | **All** | **Own only** | ❌ No | Customer cannot edit/soft-delete CA's notes; CA cannot alter customer entries. |
| `attachments` | **Own only** | **Own only** | **Own only** | ❌ No | **All** | ❌ No | ❌ No | ❌ No | Entry target must belong to same customer. Soft-delete only. |
| `change_log` | **Own only** | ❌ No | ❌ No | ❌ No | **All** | ❌ No | ❌ No | ❌ No | Append-only; written exclusively via security-definer trigger. |

---

## 3. Database Ownership Integrity (Composite Foreign Keys)

### The Cross-Customer Foreign Key Risk
In standard relational databases with single-column primary keys (`id uuid`), adding `customer_id` and an RLS check `customer_id = current_customer_id()` is insufficient to guarantee relational integrity.
*Example failure scenario*: If Customer A creates a transaction with `customer_id = customer_a_id`, but submits `category_id = customer_b_cat_id`, a standard foreign key `FOREIGN KEY (category_id) REFERENCES categories(id)` evaluates to TRUE because Customer B's category exists in the table. Consequently, Customer A's transaction is linked to Customer B's private category, leaking sensitive vendor names or hierarchy nodes in joins and reports.

### The Composite Relational Solution
To enforce tenant boundaries at the PostgreSQL relational engine layer (independent of application code or RLS), every customer-scoped relationship must use **composite unique keys** and **composite foreign keys**:

```mermaid
erDiagram
    customers ||--o{ allowed_users : "provisions"
    customers ||--|| settings : "configures (1:1)"
    customers ||--o{ categories : "owns (1:N)"
    customers ||--o{ income : "logs (1:N)"
    customers ||--o{ transactions : "logs (1:N)"
    customers ||--o{ goals : "targets (1:N)"
    customers ||--o{ ca_notes : "contains (1:N)"
    customers ||--o{ attachments : "attaches (1:N)"
    customers ||--o{ change_log : "audits (1:N)"

    categories ||--o{ categories : "(customer_id, parent_id) -> (customer_id, id)"
    categories ||--o{ transactions : "(customer_id, category_id) -> (customer_id, id)"
    categories ||--o{ goals : "(customer_id, category_id) -> (customer_id, id)"
    transactions ||--o{ ca_notes : "(customer_id, transaction_id) -> (customer_id, id)"
    income ||--o{ ca_notes : "(customer_id, income_id) -> (customer_id, id)"
    ca_notes ||--o{ ca_notes : "(customer_id, parent_note_id) -> (customer_id, id)"
    transactions ||--o{ attachments : "(customer_id, transaction_id) -> (customer_id, id)"
    income ||--o{ attachments : "(customer_id, income_id) -> (customer_id, id)"
```

### Exact Composite Constraint Specifications

1. **`public.categories`**:
   - Composite unique constraint: `UNIQUE (customer_id, id)`
   - Self-referencing composite foreign key:

     ```sql
     FOREIGN KEY (customer_id, parent_id)
     REFERENCES public.categories (customer_id, id)
     ON DELETE RESTRICT
     ```

     *Enforcement*: A category's parent bucket **must** share the identical `customer_id`. Sub-buckets can never cross customer trees.

2. **`public.transactions`**:
   - Composite unique constraint: `UNIQUE (customer_id, id)`
   - Composite foreign key to categories:

     ```sql
     FOREIGN KEY (customer_id, category_id)
     REFERENCES public.categories (customer_id, id)
     ON DELETE RESTRICT
     ```

     *Enforcement*: Transactions can **only** reference categories belonging to the exact same customer.

3. **`public.income`**:
   - Composite unique constraint: `UNIQUE (customer_id, id)`

4. **`public.goals`**:
   - Composite foreign key to categories:
     ```sql
     FOREIGN KEY (customer_id, category_id)
     REFERENCES public.categories (customer_id, id)
     ON DELETE RESTRICT
     ```
     *Enforcement*: Goals cannot target categories belonging to another customer.

5. **`public.ca_notes`**:
   - Composite unique constraint: `UNIQUE (customer_id, id)`
   - Composite foreign key to transactions:
     ```sql
     FOREIGN KEY (customer_id, transaction_id)
     REFERENCES public.transactions (customer_id, id)
     ON DELETE CASCADE
     ```
   - Composite foreign key to income:
     ```sql
     FOREIGN KEY (customer_id, income_id)
     REFERENCES public.income (customer_id, id)
     ON DELETE CASCADE
     ```
   - Composite foreign key to parent notes:
     ```sql
     FOREIGN KEY (customer_id, parent_note_id)
     REFERENCES public.ca_notes (customer_id, id)
     ON DELETE CASCADE
     ```
     *Enforcement*: Notes and reply threads cannot be attached to vouchers or notes belonging to a different customer.

6. **`public.attachments`**:
   - Composite foreign keys:
     ```sql
     FOREIGN KEY (customer_id, transaction_id) REFERENCES public.transactions (customer_id, id) ON DELETE CASCADE,
     FOREIGN KEY (customer_id, income_id) REFERENCES public.income (customer_id, id) ON DELETE CASCADE
     ```
     *Enforcement*: Receipts cannot be linked across customer vouchers.

---

## 4. Authentication & Authorization Security


### Mapping Users Using Stable `auth.uid()`

Currently, `allowed_users` matches only by email string from the JWT. To establish an immutable link to Supabase Auth accounts:

1. `allowed_users` schema is augmented with `user_id uuid unique references auth.users(id)`.
2. Prior to sign-up, `user_id` is null and `email` is pre-provisioned.
3. Upon first sign-in / registration, a trigger on `auth.users` links `auth.users.id` into `allowed_users.user_id`.
4. Subsequent authorization helper calls resolve identity via the native 128-bit integer `auth.uid()`, preventing spoofing and bypassing string comparisons.

### Authorization Functions (Preventing RLS Recursion & Ensuring Caching)

```sql
-- 1. Resolve role ('ca' or 'customer')
CREATE OR REPLACE FUNCTION public.app_role()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_aal  text;
    v_role text;
BEGIN
    -- Strict MFA assurance: reject any session below AAL2
    v_aal := coalesce(auth.jwt() ->> 'aal', '');
    IF v_aal <> 'aal2' THEN
        RETURN NULL;
    END IF;


    -- Lookup role by stable auth.uid()
    SELECT role INTO v_role
      FROM public.allowed_users
     WHERE user_id = auth.uid();

    -- Fallback for unlinked allowlist entry during registration
    IF v_role IS NULL THEN
        SELECT role INTO v_role
          FROM public.allowed_users
         WHERE email = lower(coalesce(auth.jwt() ->> 'email', ''));
    END IF;

    RETURN v_role;
END;

$$;

-- 2. Resolve customer_id for logged-in customer (returns NULL for CA)
CREATE OR REPLACE FUNCTION public.current_customer_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_aal text;
    v_cid uuid;
BEGIN
    v_aal := coalesce(auth.jwt() ->> 'aal', '');
    IF v_aal <> 'aal2' THEN
        RETURN NULL;
    END IF;

    SELECT customer_id INTO v_cid
      FROM public.allowed_users
     WHERE user_id = auth.uid();

    IF v_cid IS NULL THEN
        SELECT customer_id INTO v_cid
          FROM public.allowed_users
         WHERE email = lower(coalesce(auth.jwt() ->> 'email', ''));
    END IF;

    RETURN v_cid;
END;
$$;
```

#### RLS Recursion Prevention
- `current_customer_id()` and `app_role()` run as `SECURITY DEFINER` with fixed `search_path`, bypassing RLS on `allowed_users`.
- `allowed_users` has a non-recursive RLS policy:
  ```sql
  CREATE POLICY "allowed_users_select" ON public.allowed_users
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR email = lower(auth.jwt() ->> 'email') OR public.app_role() = 'ca');
  ```
- Functions are marked `STABLE`, allowing PostgreSQL to cache the returned UUID/role across a single SQL statement execution rather than re-querying `allowed_users` for each evaluated row.

---

## 5. RPC Security (`balance_summary` & `period_totals`)

Currently, both RPCs calculate aggregations globally and read settings from `id = 1`. In a multi-customer platform, both functions must accept `p_customer_id uuid` and enforce caller authorization guards.

### `public.balance_summary`
```sql
CREATE OR REPLACE FUNCTION public.balance_summary(
    p_customer_id uuid,
    p_month date,
    p_today date DEFAULT NULL
)
RETURNS TABLE ( ... )
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
# variable_conflict use_column
DECLARE
    v_role       text := public.app_role();
    v_caller_cid uuid := public.current_customer_id();
    ...
BEGIN
    -- 1. Authentication & MFA check
    IF v_role IS NULL OR p_month IS NULL OR p_customer_id IS NULL THEN
        RETURN;
    END IF;

    -- 2. Caller Tenancy Guard
    IF v_role = 'customer' AND p_customer_id <> v_caller_cid THEN
        RAISE EXCEPTION 'Access denied: customers may only view their own balance summary.';
    END IF;

    IF v_role = 'ca' AND NOT EXISTS (SELECT 1 FROM public.customers WHERE id = p_customer_id) THEN
        RAISE EXCEPTION 'Invalid customer ID.';
    END IF;

    -- 3. Query settings for this specific customer
    SELECT * INTO v_s FROM public.settings st WHERE st.customer_id = p_customer_id;
    IF NOT FOUND OR v_s.tracking_start_month IS NULL OR v_start < v_s.tracking_start_month THEN
        RETURN;
    END IF;

    -- 4. Calculations scoped strictly to p_customer_id
    SELECT coalesce(sum(i.amount_paise - i.tds_paise), 0) INTO v_inc_all
      FROM public.income i
     WHERE i.customer_id = p_customer_id AND i.deleted_at IS NULL
       AND i.entry_date >= v_s.tracking_start_month AND i.entry_date < v_end;

    SELECT coalesce(sum(t.amount_paise), 0) INTO v_spend_all
      FROM public.transactions t
     WHERE t.customer_id = p_customer_id AND t.deleted_at IS NULL
       AND t.entry_date >= v_s.tracking_start_month AND t.entry_date < v_end;
    ...
```

### `public.period_totals`
```sql
CREATE OR REPLACE FUNCTION public.period_totals(
    p_customer_id uuid,
    p_from date,
    p_to date
)
RETURNS TABLE ( ... )
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
    -- Filter income and spend strictly by p_customer_id
    SELECT 'income'::text, i.tax_flag, null::uuid, count(*)::bigint,
           coalesce(sum(i.amount_paise), 0)::bigint,
           coalesce(sum(i.tds_paise), 0)::bigint,
           coalesce(sum(i.amount_paise - i.tds_paise), 0)::bigint
      FROM public.income i
     WHERE i.customer_id = p_customer_id AND i.deleted_at IS NULL
       AND i.entry_date BETWEEN p_from AND p_to
     GROUP BY i.tax_flag
    UNION ALL
    SELECT 'spend'::text, t.tax_flag, t.category_id, count(*)::bigint,
           coalesce(sum(t.amount_paise), 0)::bigint, 0::bigint,
           coalesce(sum(t.amount_paise), 0)::bigint
      FROM public.transactions t
     WHERE t.customer_id = p_customer_id AND t.deleted_at IS NULL
       AND t.entry_date BETWEEN p_from AND p_to
     GROUP BY t.tax_flag, t.category_id;
$$;
```

*Security Assurance*: Because functions run as `SECURITY INVOKER`, even if parameter validation were bypassed, PostgreSQL's RLS engine filters rows by the caller's permissions. For customers, any query targeting another customer's ID returns 0 rows.

---

## 6. Triggers & Data Integrity Guards

1. **`guard_transaction_rules()`**:
   - Scope emergency fund calculation strictly to the transaction's customer:
     ```sql
     SELECT s.emergency_target_paise INTO v_target
       FROM public.settings s
      WHERE s.customer_id = new.customer_id
        FOR UPDATE;

     SELECT coalesce(sum(t.amount_paise), 0) INTO v_used
       FROM public.transactions t
      WHERE t.customer_id = new.customer_id
        AND t.from_emergency
        AND t.deleted_at IS NULL
        AND t.id <> new.id
        AND date_trunc('month', t.entry_date::timestamp) = date_trunc('month', new.entry_date::timestamp);
     ```
2. **`guard_ca_notes_text()`**:
   - If caller is a customer, they can only modify status on notes belonging to their own `customer_id`.
   - Cannot edit or soft-delete notes written by the CA.
3. **`log_ledger_change()`**:
   - Extracts `customer_id` from `NEW` or `OLD` record and records it in `change_log.customer_id`.

---

## 7. Migration Deployment, Intermediate State & Recovery

### Intermediate State Analysis (Risk of 00006 vs 00007)
If `00006` (Schema & Data Backfill) is applied and `00007` (RLS & Security) has not yet been executed:
- **The Risk**: `00006` alters `allowed_users`, changing Sneha's role from `'admin'` to `'customer'`. However, `00002` RLS policies only recognize `app_role() = 'admin'`. During this intermediate window, Sneha will immediately receive **0 rows** on all queries (apparent data disappearance).
- **The Solution**:
  1. **Deployment Window Maintenance Mode**: Return HTTP 503 or an informational maintenance screen in Next.js middleware during migration execution.
  2. **Transactional Bundling**: While split into two logical files in the repository for readability (`00006` and `00007`), the deployment execution can run them within a single atomic PostgreSQL transaction block:
     ```sql
     BEGIN;
     \i 00006_multi_customer_schema.sql
     \i 00007_multi_customer_security.sql
     COMMIT;
     ```
     This completely eliminates the intermediate state for all connected clients.

### Pre-Migration Verification Checklist
- Full database snapshot backup taken and verified via Supabase dashboard.
- Verification queries executed and baseline figures recorded:
  ```sql
  SELECT count(*) FROM public.income;
  SELECT count(*) FROM public.transactions;
  SELECT count(*) FROM public.categories;
  SELECT count(*) FROM public.settings;
  SELECT count(*) FROM public.ca_notes;
  SELECT count(*) FROM public.change_log;
  SELECT * FROM public.balance_summary('2026-11-01');
  ```

### Post-Migration Verification Checklist
- Confirm `public.customers` contains Sneha's customer record.
- Confirm zero rows across all 8 financial tables have `customer_id IS NULL`.
- Record counts match pre-migration counts exactly.
- Test cross-customer foreign key rejection:
  ```sql
  -- Attempt cross-customer category assignment (must fail with FK violation 23503)
  INSERT INTO public.transactions (customer_id, category_id, amount_paise)
  VALUES ('dummy_cust_id', 'sneha_category_id', 50000);
  ```
- Run `balance_summary(sneha_customer_id, '2026-11-01')` and verify figures match pre-migration baseline to the exact paise.

---

## 8. Application Compatibility Audit

Inspection of application code identified the following required updates:

| File Path | Component / Function | Current Two-User Assumption | Required Multi-Customer Refactoring |
| :--- | :--- | :--- | :--- |
| `App/lib/types.ts` | `Role` | `type Role = "admin" \| "auditor"` | Change to `type Role = "customer" \| "ca"`. Add `CustomerRow`. Add `customer_id: string` to all row types. |
| `App/lib/types.ts` | `SettingsRow` | `id: number` | Update to `customer_id: string; id?: number`. |
| `App/lib/session.ts` | `Session` | `{ supabase, user, role }` | Add `customerId: string \| null`. |
| `App/lib/session.ts` | `getSession()` | Queries `allowed_users` by email string | Query by `user_id = auth.uid()` with email fallback; return `customerId`. |
| `App/lib/session.ts` | `requireAdmin()` | Checks `session.role !== "admin"` | Replace with `requireCustomer()` (verifies role is customer and `customerId` is set). |
| `App/app/actions/entries.ts` | `createIncome`, `createTransaction` | Inserts `{ created_by: user.id }` | Inject `customer_id: auth.session.customerId`. |
| `App/app/actions/entries.ts` | `getEmergencyFundStatus` | Queries `settings where id = 1` and all transactions | Query `settings where customer_id = ...` and transactions of that customer. |
| `App/app/actions/entries.ts` | `getHistory` | Queries `change_log` by `row_id` only | Scope query by `customer_id`. |
| `App/app/actions/entries.ts` | `authorDisplay` | Line 322: `session.role === "admin" ? "Auditor" : "Owner"` | Display client name / "Client" when viewed by CA. |
| `App/app/actions/categories.ts` | `addCategory` | Inserts category globally | Inject `customer_id: auth.session.customerId`. |
| `App/app/actions/categories.ts` | `loadActive` | Queries categories database-wide | Filter by `customer_id`. |
| `App/app/actions/settings.ts` | `getSettings`, `updateSettings` | Queries `settings where id = 1` | Query by `customer_id`. |
| `App/app/actions/notes.ts` | `createNote`, `getInboxNotes`, `getOpenNotesCount` | Queries and counts database-wide | Scope queries by `customer_id` for customers; support customer filtering for CA. |
| `App/app/(app)/layout.tsx` | Layout data fetch | Autocomplete queries `income.source` and `transactions.payment_method` database-wide | Scope queries by caller's `customer_id` to prevent cross-customer vendor/client leaks. |
| `App/app/(app)/layout.tsx` | Navigation & Header | Displays binary "Admin" vs "Auditor" badge | Display customer name for customers; for CA, display Customer Switcher. |
| `App/app/(app)/page.tsx` | Dashboard | Calls `balance_summary` without customer parameter | Pass `customerId` to RPC. |
| `App/app/(app)/ledger/page.tsx` | Ledger view | Queries `income` and `transactions` without customer filter | Filter by `customer_id`. |
| `App/app/(app)/summary/page.tsx` | Summary view | Calls `period_totals` without customer parameter | Pass `customerId` to RPC. |
| `App/components/EntryProvider.tsx` | Client provider | Binds categories and entries | Ensure state is customer-scoped. |

---

## 9. Outstanding Decisions for User Confirmation

1. **Role Naming Convention**:
   - *Option A*: Adopt `'ca'` and `'customer'`.
   - *Option B*: Retain `'auditor'` (for Khanak) and use `'customer'` (for clients).
2. **CA Active Customer Routing**:
   - *Option A (Recommended)*: URL-driven routes `/c/[customerId]/ledger`, `/c/[customerId]/summary`. Immune to tab concurrency bugs and bookmarkable.
   - *Option B*: Cookie-driven active customer selector with un-prefixed URLs.
3. **Customer Provisioning Trigger**:
   - Automatically seed initial settings and default categories (`Emergency Fund`, `Savings`, `Expenses`) via a PostgreSQL trigger on `public.customers` insertion.

---

Related: [[Security Checklist]], [[Build Phases]], [[CA Auditor Requirements]], [[Money Model]], [[Phase 1 Data Model]], [[Phase 5A Notes]]
