# Removing a Customer

This operational guide details the two manual procedures for removing customer data in [[Cents Overview|Cents]]. Because Cents enforces strict privacy and no-hard-delete rules via client actions, permanent removals and test data wipes are performed directly in the Supabase SQL Editor by Sneha (database owner).

> [!WARNING]
> Both procedures are **irreversible**. Always offer the customer a complete data export (Excel workbook or JSON dump) before executing either script.

---

## 1. Complete Customer Removal

Use this script when a customer closes their account and requests complete deletion of all records and access rights, **or** to clean up an incomplete customer account if a `/friends` creation error occurs after the Auth login was already created.

> [!NOTE]
> **`owner_actions` Audit Retention:** `public.owner_actions` is strictly append-only (updates, deletes, and truncates are blocked for every database role by trigger). If the customer was provisioned or had an authenticator reset via `/friends`, those administrative audit entries retain the target email address and timestamp for security auditability and are preserved intentionally.

### Pre-requisites & Steps
1. Offer and deliver a data export to the customer.
2. Open the Supabase project dashboard -> **SQL Editor**.
3. Replace `<CUSTOMER_EMAIL_LOWERCASE>` with the customer's actual lowercase email.
4. Run the script once (it purges all database rows and all private receipt files in Supabase Storage automatically).
5. In the Supabase Dashboard, navigate to **Authentication -> Users**, find the user, and delete the authentication account.

### SQL Script: `Admin script - remove a customer completely.sql`

```sql
-- Cents: REMOVE a customer completely (their data and their access).
-- Run in the Supabase SQL editor, ONCE, after editing the email. It cannot be undone:
-- offer the customer a data export first. Afterwards, delete their login in the dashboard
-- (Authentication > Users). Private receipt files are purged automatically from storage.
do $$
declare
    v_email text := '<CUSTOMER_EMAIL_LOWERCASE>';
    v_id    uuid;
    v_role  text;
begin
    select a.user_id, a.role into v_id, v_role from public.allowed_users a where a.email = lower(v_email);
    if v_role is distinct from 'customer' then
        raise exception 'That email is not a customer on the allowlist.';
    end if;

    if v_id is not null then
        delete from storage.objects     where bucket_id = 'receipts' and (storage.foldername(name))[1] = v_id::text;
        delete from public.ca_notes     where customer_id = v_id;
        delete from public.attachments  where customer_id = v_id;
        delete from public.goals        where customer_id = v_id;
        delete from public.transactions where customer_id = v_id;
        delete from public.income       where customer_id = v_id;
        delete from public.categories   where customer_id = v_id;
        delete from public.settings     where customer_id = v_id;
        delete from public.export_log   where customer_id = v_id;
        delete from public.customers    where id = v_id;
        delete from public.change_log   where customer_id = v_id;
    end if;
    delete from public.allowed_users where email = lower(v_email);
    raise notice 'Customer % and all their receipt files removed. Now delete their login in the dashboard.', v_email;
end $$;
```

---

## 2. Wipe a Customer's Entries (Account Preserved)

Use this script to wipe test entries prior to go-live or to give an existing customer a clean slate without deleting their login credentials or default category foundation.

### What It Does
- Deletes all `income`, `transactions`, `ca_notes`, `goals`, `attachments`, `export_log`, and `change_log` rows for that customer.
- Resets custom sub-categories and restores default top-level system categories (`emergency_fund`, `savings`, `expenses`).
- Resets `settings` to baseline defaults (0 opening balance, null tracking start month).
- Preserves the `allowed_users`, `customers`, and Supabase auth login accounts.

### SQL Script: `Admin script - wipe a customer's entries.sql`

```sql
-- Cents: WIPE a customer's entries but keep their account.
-- Use it to clear test entries (or at go-live). Run in the Supabase SQL editor, ONCE, after editing the email.
-- It deletes: income, spending, notes, goals, attachment records and receipt files, added buckets, the change log and
-- the export log for that customer, and resets their settings. It cannot be undone.
do $$
declare
    v_email text := '<CUSTOMER_EMAIL_LOWERCASE>';
    v_id    uuid;
    v_role  text;
begin
    select a.user_id, a.role into v_id, v_role from public.allowed_users a where a.email = lower(v_email);
    if v_id is null or v_role is distinct from 'customer' then
        raise exception 'No customer with that email (or their login has not been created yet).';
    end if;

    delete from storage.objects     where bucket_id = 'receipts' and (storage.foldername(name))[1] = v_id::text;
    delete from public.ca_notes     where customer_id = v_id;
    delete from public.attachments  where customer_id = v_id;
    delete from public.goals        where customer_id = v_id;
    delete from public.transactions where customer_id = v_id;
    delete from public.income       where customer_id = v_id;

    update public.categories set deleted_at = null, deleted_by = null
     where customer_id = v_id and parent_id is null and kind in ('emergency_fund', 'savings', 'expenses');
    delete from public.categories
     where customer_id = v_id and (parent_id is not null or kind not in ('emergency_fund', 'savings', 'expenses'));

    update public.settings
       set opening_balance_paise = 0, tracking_start_month = null, floor_basis = 'total',
           emergency_target_paise = 50000, balance_floor_paise = 1500000, warning_buffer_paise = 500000
     where customer_id = v_id;

    delete from public.export_log where customer_id = v_id;
    delete from public.change_log where customer_id = v_id;   -- last, so it also forgets the steps above
    raise notice 'Entries wiped for %', v_email;
end $$;
```

---

## 3. Related References
- [[Manage Friends]] — Owner-only friend creation, authenticator resets, and failure recovery.
- [[Cents Decisions]] — Decisions regarding customer scoping and administrative removal.
- [[Security Checklist]] — Data destruction and privacy hygiene.
- [[Backups]] — Snapshot routines prior to performing manual administrative scripts.

