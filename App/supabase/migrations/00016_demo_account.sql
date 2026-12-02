-- ============================================================================
-- Migration 00016: Locked-Down Public Demo Account (is_demo)
-- ============================================================================
-- Adds boolean flag `public.allowed_users.is_demo` (default false):
--   * At most ONE demo account (partial unique index).
--   * Demo must be role = 'customer' and NEVER is_owner or 'auditor'.
--   * Only SQL Editor (postgres) can set or change is_demo, or change the demo password.
--   * public.app_role() allows AAL1 ONLY when role = 'customer', is_demo = true, is_owner = false.
--     Every other customer, auditor, and owner continues to require AAL2 strictly.
--   * public.is_owner() remains strictly AAL2 + is_owner = true.
--   * Receipts bucket policies block uploads/updates for demo accounts.
-- ============================================================================

begin;

-- 1. Column, constraints, and single-demo partial unique index
alter table public.allowed_users
    add column if not exists is_demo boolean not null default false;

alter table public.allowed_users
    drop constraint if exists allowed_users_demo_must_be_customer,
    add constraint allowed_users_demo_must_be_customer
        check (not is_demo or (role = 'customer' and not is_owner));

create unique index if not exists allowed_users_one_demo
    on public.allowed_users (is_demo)
    where is_demo = true;

-- 2. Guard trigger on public.allowed_users: only SQL Editor ('postgres') may touch is_demo
create or replace function public.guard_allowed_users_demo()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
    if current_user <> 'postgres' then
        if tg_op = 'INSERT' then
            if new.is_demo then
                raise exception 'is_demo can only be granted via the Supabase SQL Editor.';
            end if;
        elsif tg_op = 'UPDATE' then
            if new.is_demo is distinct from old.is_demo then
                raise exception 'is_demo cannot be changed from the application.';
            end if;
            if old.is_demo then
                raise exception 'The demo account cannot be modified from the application.';
            end if;
        elsif tg_op = 'DELETE' then
            if old.is_demo then
                raise exception 'The demo account cannot be deleted from the application.';
            end if;
        end if;
    end if;

    if tg_op = 'DELETE' then
        return old;
    end if;
    return new;
end;
$$;

drop trigger if exists trg_guard_allowed_users_demo on public.allowed_users;
create trigger trg_guard_allowed_users_demo
    before insert or update or delete on public.allowed_users
    for each row execute function public.guard_allowed_users_demo();

-- 3. Helper RPC: public.is_demo_user()
create or replace function public.is_demo_user()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select coalesce(
        auth.uid() is not null
        and exists (
            select 1
              from public.allowed_users a
             where a.user_id = auth.uid()
               and a.role = 'customer'
               and a.is_demo = true
               and a.is_owner = false
        ),
        false
    );
$$;

revoke all on function public.is_demo_user() from public, anon;
grant execute on function public.is_demo_user() to authenticated;

-- 4. Update public.app_role() to permit AAL1 ONLY for the single demo customer row
create or replace function public.app_role()
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
    v_role     text;
    v_is_demo  boolean;
    v_is_owner boolean;
    v_aal      text;
begin
    if auth.uid() is null then
        return null;
    end if;

    select a.role, a.is_demo, a.is_owner
      into v_role, v_is_demo, v_is_owner
      from public.allowed_users a
     where a.user_id = auth.uid();

    if not found then
        return null;
    end if;

    v_aal := coalesce(auth.jwt() ->> 'aal', '');
    if v_aal = 'aal2' then
        return v_role;
    end if;

    if v_aal = 'aal1'
       and v_role = 'customer'
       and v_is_demo = true
       and v_is_owner = false then
        return 'customer';
    end if;

    return null;
end;
$$;

-- 5. Guard auth.users password updates for demo accounts (only postgres in SQL Editor may change)
create or replace function public._auth_user_is_demo(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select coalesce(
        exists (
            select 1
              from public.allowed_users a
             where a.user_id = p_user_id
               and a.is_demo = true
        ),
        false
    );
$$;

revoke all on function public._auth_user_is_demo(uuid) from public, anon;
grant execute on function public._auth_user_is_demo(uuid) to authenticated, service_role, supabase_auth_admin, postgres;

create or replace function public.guard_demo_password_change()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
    if current_user = 'postgres' then
        return new;
    end if;

    if new.encrypted_password is distinct from old.encrypted_password
       and public._auth_user_is_demo(old.id) then
        raise exception 'Demo account password can only be changed via the Supabase SQL Editor.';
    end if;

    return new;
end;
$$;

drop trigger if exists on_auth_user_demo_password_guard on auth.users;
create trigger on_auth_user_demo_password_guard
    before update of encrypted_password on auth.users
    for each row execute function public.guard_demo_password_change();

-- 6. Storage RLS hardening: prevent demo account from uploading/replacing receipt files
drop policy if exists receipts_insert on storage.objects;
create policy receipts_insert on storage.objects
    for insert to authenticated
    with check (
        bucket_id = 'receipts'
        and not public.is_demo_user()
        and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.own_customer(((storage.foldername(name))[1])::uuid)
    );

drop policy if exists receipts_update on storage.objects;
create policy receipts_update on storage.objects
    for update to authenticated
    using (
        bucket_id = 'receipts'
        and not public.is_demo_user()
        and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.own_customer(((storage.foldername(name))[1])::uuid)
    )
    with check (
        bucket_id = 'receipts'
        and not public.is_demo_user()
        and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.own_customer(((storage.foldername(name))[1])::uuid)
    );

-- 7. Privilege & AAL1/AAL2 assertions (rolls back entire migration on any failure)
do $$
declare
    v_rec record;
    v_role_out text;
begin
    if not has_function_privilege('authenticated', 'public.is_demo_user()', 'EXECUTE') then
        raise exception 'Expected authenticated role to execute public.is_demo_user()';
    end if;
    if has_function_privilege('anon', 'public.is_demo_user()', 'EXECUTE') then
        raise exception 'Expected anon role NOT to execute public.is_demo_user()';
    end if;
    if has_function_privilege('public', 'public.is_demo_user()', 'EXECUTE') then
        raise exception 'Expected public role NOT to execute public.is_demo_user()';
    end if;

    for v_rec in
        select a.user_id, a.role, a.is_owner, a.is_demo
          from public.allowed_users a
         where a.user_id is not null
    loop
        -- Simulate AAL1 for this user
        perform set_config(
            'request.jwt.claims',
            jsonb_build_object('sub', v_rec.user_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
            true
        );
        v_role_out := public.app_role();
        if not v_rec.is_demo then
            if v_role_out is not null then
                raise exception 'Regression: app_role() returned non-null (%) at AAL1 for non-demo user %', v_role_out, v_rec.user_id;
            end if;
        else
            if v_role_out is distinct from 'customer' then
                raise exception 'Expected app_role() = customer at AAL1 for demo user %', v_rec.user_id;
            end if;
        end if;
        if public.is_owner() then
            raise exception 'Regression: is_owner() returned true at AAL1 for user %', v_rec.user_id;
        end if;

        -- Simulate AAL2 for this user
        perform set_config(
            'request.jwt.claims',
            jsonb_build_object('sub', v_rec.user_id::text, 'role', 'authenticated', 'aal', 'aal2')::text,
            true
        );
        v_role_out := public.app_role();
        if v_role_out is distinct from v_rec.role then
            raise exception 'Regression: app_role() at AAL2 expected %, got %', v_rec.role, v_role_out;
        end if;
        if public.is_owner() is distinct from (v_rec.role = 'customer' and v_rec.is_owner) then
            raise exception 'Regression: is_owner() mismatch at AAL2 for user %', v_rec.user_id;
        end if;
    end loop;

    perform set_config('request.jwt.claims', '', true);
end;
$$;

commit;
