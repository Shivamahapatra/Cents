# Manage Friends (Owner-Only Portal)

Documentation for the owner-only `/friends` access directory, migration `00012_owner_friend_management.sql`, secret key isolation, and SQL Editor verification checks.

See also: [[Adding a Friend]], [[Removing a Customer]], [[Security Checklist]], [[Friend Guide]].

---

## 1. Security Model & Database Design

1. **Owner Identification (`public.allowed_users.is_owner`)**:
   - At most **one** account (`allowed_users_one_owner` partial unique index) may hold `is_owner = true`, and the owner must always have `role = 'customer'`.
   - `public.is_owner()` requires an active **`aal2`** session matched by `auth.uid()`.
   - Protected by a **normal `SECURITY INVOKER` trigger** (`guard_allowed_users_owner()`): blocks setting `is_owner`, modifying/deleting the owner row, modifying/deleting any `auditor` row, or inserting an `auditor` row whenever `current_user in ('authenticated', 'anon', 'service_role')`. Only direct SQL in the Supabase SQL Editor (`postgres`) — or `SECURITY DEFINER` triggers owned by `postgres` such as `on_auth_user_created_provision()` — can make those updates.

2. **Append-Only Owner Audit Log (`public.owner_actions`)**:
   - Protected by RLS (`owner_actions_select` for `public.is_owner()`) and `guard_owner_actions_append_only()` triggers blocking `UPDATE`, `DELETE`, and `TRUNCATE` for **every role** (including `postgres` and `service_role`).
   - Records `actor_id`, `action` (`'add_friend'` or `'reset_mfa'`), `target_email`, `target_user_id`, metadata, and `created_at` (retaining `target_email` for audit even if a customer is later removed).

3. **Service Role Isolation**:
   - `SUPABASE_SERVICE_ROLE_KEY` lives **only** inside `App/lib/supabase/admin.ts` with `import "server-only";`.
   - Set **only** in **Vercel → Project Settings → Environment Variables → Production** as a **Sensitive** variable (never in `.env.local` and never in Preview/Development).
   - Never exposed to client components, logs, or error messages; verified by `App/lib/serviceRoleGuard.test.ts`.

4. **First-Login Temporary Password Provisioning (`00012` + `00013`)**:
   - `addFriend` inserts the allowlist placeholder row, then calls `admin.auth.admin.createUser` with `app_metadata: { require_password_change: true }`.
   - Because GoTrue inserts `auth.users` before populating `raw_app_meta_data`, `addFriend` explicitly sets `customers.must_change_password = true` right after `createUser` returns, and migration `00013_require_password_change_on_metadata_update.sql` adds an `AFTER UPDATE OF raw_app_meta_data ON auth.users` trigger (`sync_require_password_change()`) as database-level defense-in-depth.
   - If `createUser` fails before a login is created, only the unused `allowed_users` placeholder (`user_id is null`) is deleted.
   - If any step **after** `createUser` fails, `addFriend` automatically rolls back (`categories`, `settings`, `customers`, `change_log`, `admin.auth.admin.deleteUser`, and `allowed_users`), returns a generic error, and never shows or returns the temporary password.
   - After the friend signs in and completes 2FA enrollment (`aal2`), `AppLayout` renders `<ForcePasswordChangeGate />` (Option 1), requiring them to set a personal password before using Cents.

---

## 2. SQL Editor Test Script for Migration `00012`

> [!IMPORTANT]
> - Run this script **only when the app is idle** (no concurrent signups or user updates).
> - **Before running**, record baseline counts:
>   ```sql
>   select
>     (select count(*) from public.allowed_users) as allowed_users_count,
>     (select count(*) from auth.users) as auth_users_count;
>   ```
> - Run the test script below (wrapped in `begin ... rollback;`). Compare both counts afterwards — they must be identical.
> - If any unexpected statement errors and leaves your SQL Editor session in an aborted transaction, run `rollback;` alone before running anything else.

```sql
-- ============================================================================
-- Cents 00012 Verification Script (Safe: rolls back all changes at the end)
--
-- IMPORTANT BEFORE RUNNING:
-- 1. Run ONLY when the app is idle.
-- 2. Record counts before running:
--      select (select count(*) from public.allowed_users) as allowed_before,
--             (select count(*) from auth.users) as auth_before;
-- 3. Promote your owner account first:
--      update public.allowed_users set is_owner = true where email = '<your_email_lowercase>';
-- 4. If an unhandled error aborts the transaction, run `rollback;` alone!
-- 5. After running, re-check the counts above to confirm they did not change.
-- ============================================================================
begin;

do $$
declare
    v_owner_id     uuid;
    v_owner_uid    uuid;
    v_owner_email  text;
    v_aud_id       uuid;
    v_temp_cust_id uuid;
    v_cust_uid     uuid := gen_random_uuid();
    v_aud_uid      uuid := gen_random_uuid();
    v_linked_uid   uuid;
    v_must_change  boolean;
    v_cat_count    int;
    v_is_owner_res boolean;
begin
    -- 0. Locate promoted owner row
    select a.id, a.user_id, a.email
      into v_owner_id, v_owner_uid, v_owner_email
      from public.allowed_users a
     where a.is_owner = true
     limit 1;

    if v_owner_id is null or v_owner_uid is null then
        raise exception 'Promote your owner account first: UPDATE public.allowed_users SET is_owner = true WHERE email = ''<your_email_lowercase>'';';
    end if;

    -- ========================================================================
    -- (a1) As authenticated (with AAL2 request.jwt.claims): blocked by privileges
    -- ========================================================================
    begin
        set local role authenticated;
        perform set_config('request.jwt.claims', json_build_object(
            'sub', v_owner_uid::text,
            'role', 'authenticated',
            'email', v_owner_email,
            'aal', 'aal2'
        )::text, true);

        update public.allowed_users set is_owner = false where id = v_owner_id;
        raise exception 'FAIL: authenticated updated allowed_users!';
    exception when insufficient_privilege or raise_exception then
        if sqlerrm like 'FAIL:%' then raise; end if;
        raise notice 'PASS [a1 - authenticated blocked by privileges]: %', sqlerrm;
    end;

    -- ========================================================================
    -- (a2) As authenticated even if temporary grant + RLS policy existed:
    --      proves trg_guard_allowed_users_owner blocks authenticated directly.
    -- ========================================================================
    begin
        grant update on public.allowed_users to authenticated;
        create policy temp_test_upd on public.allowed_users for update to authenticated using (true) with check (true);

        set local role authenticated;
        perform set_config('request.jwt.claims', json_build_object(
            'sub', v_owner_uid::text,
            'role', 'authenticated',
            'email', v_owner_email,
            'aal', 'aal2'
        )::text, true);

        update public.allowed_users set is_owner = false where id = v_owner_id;
        raise exception 'FAIL: guard trigger allowed authenticated to change is_owner!';
    exception when raise_exception then
        if sqlerrm like 'FAIL:%' then raise; end if;
        raise notice 'PASS [a2 - guard trigger blocked authenticated]: %', sqlerrm;
    end;

    -- ========================================================================
    -- (a3) As authenticated at AAL1: is_owner() and owner RPCs denied
    -- ========================================================================
    begin
        set local role authenticated;
        perform set_config('request.jwt.claims', json_build_object(
            'sub', v_owner_uid::text,
            'role', 'authenticated',
            'email', v_owner_email,
            'aal', 'aal1'
        )::text, true);

        select public.is_owner() into v_is_owner_res;
        if v_is_owner_res then
            raise exception 'FAIL: is_owner() returned true at AAL1!';
        end if;
        perform * from public.owner_list_allowed_users();
        raise exception 'FAIL: owner_list_allowed_users() succeeded at AAL1!';
    exception when raise_exception then
        if sqlerrm like 'FAIL:%' then raise; end if;
        raise notice 'PASS [a3 - owner at AAL1 denied]: %', sqlerrm;
    end;
    reset role;
    perform set_config('request.jwt.claims', '', true);

    -- ========================================================================
    -- (a4) As service_role: protected writes blocked; normal customer insert OK
    -- ========================================================================
    begin
        set local role service_role;
        insert into public.allowed_users (email, role, display_name, is_owner)
        values ('__guard_test_owner@example.invalid', 'customer', 'Fake Owner', true);
        raise exception 'FAIL: service_role inserted is_owner = true!';
    exception
        when insufficient_privilege then
            raise notice 'NOTE [a4a - insufficient_privilege for service_role]: service_role lacks INSERT privileges on allowed_users (%); verify grants before deploying addFriend!', sqlerrm;
        when raise_exception then
            if sqlerrm like 'FAIL:%' then raise; end if;
            raise notice 'PASS [a4a - service_role insert is_owner=true blocked]: %', sqlerrm;
    end;
    reset role;

    begin
        set local role service_role;
        insert into public.allowed_users (email, role, display_name)
        values ('__guard_test_aud_bad@example.invalid', 'auditor', 'Fake Auditor');
        raise exception 'FAIL: service_role inserted auditor!';
    exception
        when insufficient_privilege then
            raise notice 'NOTE [a4b - insufficient_privilege for service_role]: %', sqlerrm;
        when raise_exception then
            if sqlerrm like 'FAIL:%' then raise; end if;
            raise notice 'PASS [a4b - service_role insert auditor blocked]: %', sqlerrm;
    end;
    reset role;

    begin
        set local role service_role;
        update public.allowed_users set is_owner = false where id = v_owner_id;
        raise exception 'FAIL: service_role modified owner is_owner!';
    exception
        when insufficient_privilege then
            raise notice 'NOTE [a4c - insufficient_privilege for service_role]: %', sqlerrm;
        when raise_exception then
            if sqlerrm like 'FAIL:%' then raise; end if;
            raise notice 'PASS [a4c - service_role update owner blocked]: %', sqlerrm;
    end;
    reset role;

    begin
        set local role service_role;
        delete from public.allowed_users where id = v_owner_id;
        raise exception 'FAIL: service_role deleted owner!';
    exception
        when insufficient_privilege then
            raise notice 'NOTE [a4d - insufficient_privilege for service_role]: %', sqlerrm;
        when raise_exception then
            if sqlerrm like 'FAIL:%' then raise; end if;
            raise notice 'PASS [a4d - service_role delete owner blocked]: %', sqlerrm;
    end;
    reset role;

    -- Explicit check: service_role CAN insert a normal customer row into allowed_users
    begin
        set local role service_role;
        insert into public.allowed_users (email, role, display_name)
        values ('__guard_test_cust@example.invalid', 'customer', 'Guard Test Customer')
        returning id into v_temp_cust_id;
        reset role;
        raise notice 'PASS [a4e - service_role normal customer insert succeeded]: id=%', v_temp_cust_id;
    exception
        when insufficient_privilege then
            reset role;
            raise exception 'FAIL [a4e - service_role lacks INSERT/SELECT privilege on public.allowed_users (addFriend will fail in production)]: %', sqlerrm;
    end;

    -- Service role CANNOT promote that customer to owner
    begin
        set local role service_role;
        update public.allowed_users set is_owner = true where id = v_temp_cust_id;
        raise exception 'FAIL: service_role promoted customer to owner!';
    exception when raise_exception then
        if sqlerrm like 'FAIL:%' then raise; end if;
        raise notice 'PASS [a4f - service_role promote customer blocked]: %', sqlerrm;
    end;
    reset role;

    -- Service role CANNOT touch an existing auditor row (if one exists)
    select a.id into v_aud_id from public.allowed_users a where a.role = 'auditor' limit 1;
    if v_aud_id is not null then
        begin
            set local role service_role;
            update public.allowed_users set display_name = 'Changed' where id = v_aud_id;
            raise exception 'FAIL: service_role updated auditor!';
        exception when raise_exception then
            if sqlerrm like 'FAIL:%' then raise; end if;
            raise notice 'PASS [a4g - service_role update auditor blocked]: %', sqlerrm;
        end;
        reset role;

        begin
            set local role service_role;
            delete from public.allowed_users where id = v_aud_id;
            raise exception 'FAIL: service_role deleted auditor!';
        exception when raise_exception then
            if sqlerrm like 'FAIL:%' then raise; end if;
            raise notice 'PASS [a4h - service_role delete auditor blocked]: %', sqlerrm;
        end;
        reset role;
    end if;

    -- ========================================================================
    -- (b) As postgres (SQL Editor): updating is_owner SUCCEEDS
    -- ========================================================================
    update public.allowed_users set is_owner = false where id = v_owner_id;
    update public.allowed_users set is_owner = true  where id = v_owner_id;
    raise notice 'PASS [b - postgres update is_owner succeeded]';

    -- ========================================================================
    -- (c) on_auth_user_created_provision still works for customer + auditor
    -- ========================================================================
    insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at,
        confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
        '00000000-0000-0000-0000-000000000000', v_cust_uid, 'authenticated', 'authenticated',
        '__guard_test_cust@example.invalid', '',
        now(), '{"provider":"email","providers":["email"],"require_password_change":true}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', ''
    );

    select user_id into v_linked_uid from public.allowed_users where id = v_temp_cust_id;
    select must_change_password into v_must_change from public.customers where id = v_cust_uid;
    select count(*) into v_cat_count from public.categories where customer_id = v_cust_uid;
    if v_linked_uid is distinct from v_cust_uid
       or v_must_change is distinct from true
       or not exists (select 1 from public.settings where customer_id = v_cust_uid)
       or v_cat_count <> 3 then
        raise exception 'FAIL: customer provisioning or atomic must_change_password failed!';
    end if;
    raise notice 'PASS [c1 - on_auth_user_created_provision + must_change_password succeeded for customer]';

    delete from public.allowed_users where role = 'auditor';
    insert into public.allowed_users (email, role, display_name)
    values ('__guard_test_aud@example.invalid', 'auditor', 'Guard Test Auditor');

    insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at,
        confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
        '00000000-0000-0000-0000-000000000000', v_aud_uid, 'authenticated', 'authenticated',
        '__guard_test_aud@example.invalid', '',
        now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', ''
    );

    select user_id into v_linked_uid
      from public.allowed_users
     where email = '__guard_test_aud@example.invalid';
    if v_linked_uid is distinct from v_aud_uid
       or exists (select 1 from public.customers where id = v_aud_uid) then
        raise exception 'FAIL: auditor provisioning did not link user_id cleanly!';
    end if;
    raise notice 'PASS [c2 - on_auth_user_created_provision succeeded for auditor]';

    -- ========================================================================
    -- (d) owner_actions is append-only for EVERY role (including postgres)
    -- ========================================================================
    set local role authenticated;
    perform set_config('request.jwt.claims', json_build_object(
        'sub', v_owner_uid::text,
        'role', 'authenticated',
        'email', v_owner_email,
        'aal', 'aal2'
    )::text, true);
    perform public.log_owner_action('add_friend', '__guard_test_cust@example.invalid', v_cust_uid, '{}'::jsonb);
    reset role;
    perform set_config('request.jwt.claims', '', true);

    begin
        update public.owner_actions set target_email = 'tampered@example.invalid'
         where target_email = '__guard_test_cust@example.invalid';
        raise exception 'FAIL: postgres updated owner_actions!';
    exception when raise_exception then
        if sqlerrm like 'FAIL:%' then raise; end if;
        raise notice 'PASS [d1 - owner_actions update blocked for postgres]: %', sqlerrm;
    end;

    begin
        delete from public.owner_actions where target_email = '__guard_test_cust@example.invalid';
        raise exception 'FAIL: postgres deleted from owner_actions!';
    exception when raise_exception then
        if sqlerrm like 'FAIL:%' then raise; end if;
        raise notice 'PASS [d2 - owner_actions delete blocked for postgres]: %', sqlerrm;
    end;

    begin
        truncate table public.owner_actions;
        raise exception 'FAIL: postgres truncated owner_actions!';
    exception when raise_exception then
        if sqlerrm like 'FAIL:%' then raise; end if;
        raise notice 'PASS [d3 - owner_actions truncate blocked for postgres]: %', sqlerrm;
    end;

    raise notice 'ALL 00012 GUARD & PROVISIONING TESTS PASSED.';
end $$;

rollback;
```
