-- Migration 00012_owner_friend_management.sql
-- Owner-only Friend Management, Audit Log, and Database-level Guards
-- Run AFTER 00001 to 00010, once only. Do NOT run automatically.
--
-- After running this migration, promote your own account in the Supabase SQL Editor:
--   update public.allowed_users
--      set is_owner = true
--    where email = '<your_email_lowercase>';

-- ============================================================================
-- 1. Owner flag on public.allowed_users & first-login password flag on customers
-- ============================================================================
alter table public.allowed_users
    add column if not exists is_owner boolean not null default false;

alter table public.allowed_users
    drop constraint if exists allowed_users_owner_must_be_customer,
    add constraint allowed_users_owner_must_be_customer check (not is_owner or role = 'customer');

create unique index if not exists allowed_users_one_owner
    on public.allowed_users (is_owner)
    where is_owner = true;

alter table public.customers
    add column if not exists must_change_password boolean not null default false;

grant update (must_change_password) on public.customers to authenticated;

-- ============================================================================
-- 2. Atomic customer provisioning with optional must_change_password flag
--    When GoTrue creates a user via auth.admin.createUser with
--    app_metadata: { require_password_change: true }, this SECURITY DEFINER
--    trigger sets customers.must_change_password = true in the same transaction.
-- ============================================================================
create or replace function public.on_auth_user_created_provision()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_a record;
begin
    update public.allowed_users set user_id = new.id
     where email = lower(new.email)
    returning * into v_a;

    if found and v_a.role = 'customer' then
        -- new friends start with sharing OFF; they decide for themselves
        perform public.provision_customer(new.id, v_a.display_name, false);

        if coalesce(new.raw_app_meta_data ->> 'require_password_change', '') = 'true' then
            update public.customers
               set must_change_password = true
             where id = new.id;
        end if;
    end if;
    return new;
end;
$$;

-- ============================================================================
-- 3. Helper function: public.is_owner()
--    Requires an active AAL2 (MFA-verified) session and matches by auth.uid()
-- ============================================================================
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select coalesce(
        coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
        and auth.uid() is not null
        and exists (
            select 1
              from public.allowed_users a
             where a.user_id = auth.uid()
               and a.role = 'customer'
               and a.is_owner = true
        ),
        false
    );
$$;

revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

-- ============================================================================
-- 4. Normal (SECURITY INVOKER) guard trigger on public.allowed_users
--    Blocks protected mutations whenever current_user is an API role
--    ('authenticated', 'anon', 'service_role'). Allows them for the SQL Editor
--    ('postgres') and for SECURITY DEFINER triggers owned by postgres such as
--    on_auth_user_created_provision().
-- ============================================================================
create or replace function public.guard_allowed_users_owner()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
    if current_user in ('authenticated', 'anon', 'service_role') then
        if tg_op = 'INSERT' then
            if new.is_owner then
                raise exception 'is_owner can only be granted via the Supabase SQL Editor.';
            end if;
            if new.role <> 'customer' then
                raise exception 'Only customer accounts can be added from the application.';
            end if;
        elsif tg_op = 'UPDATE' then
            if new.is_owner is distinct from old.is_owner then
                raise exception 'is_owner cannot be changed from the application.';
            end if;
            if old.is_owner then
                raise exception 'The owner account cannot be modified from the application.';
            end if;
            if old.role = 'auditor' or new.role = 'auditor' then
                raise exception 'Auditor accounts cannot be modified from the application.';
            end if;
            if new.role is distinct from old.role
               or new.email is distinct from old.email
               or new.user_id is distinct from old.user_id then
                raise exception 'Allowed user email, role, and user_id cannot be changed from the application.';
            end if;
        elsif tg_op = 'DELETE' then
            if old.is_owner then
                raise exception 'The owner account cannot be deleted from the application.';
            end if;
            if old.role = 'auditor' then
                raise exception 'Auditor accounts cannot be deleted from the application.';
            end if;
        end if;
    end if;

    if tg_op = 'DELETE' then
        return old;
    end if;
    return new;
end;
$$;

drop trigger if exists trg_guard_allowed_users_owner on public.allowed_users;
create trigger trg_guard_allowed_users_owner
    before insert or update or delete on public.allowed_users
    for each row execute function public.guard_allowed_users_owner();

-- ============================================================================
-- 5. Owner Audit Table: public.owner_actions (RLS + append-only for EVERY role)
-- ============================================================================
create table if not exists public.owner_actions (
    id             uuid primary key default gen_random_uuid(),
    actor_id       uuid not null references auth.users (id),
    action         text not null check (action in ('add_friend', 'reset_mfa')),
    target_email   text not null,
    target_user_id uuid,
    metadata       jsonb not null default '{}'::jsonb,
    created_at     timestamptz not null default now()
);

create index if not exists owner_actions_created_idx
    on public.owner_actions (created_at desc);
create index if not exists owner_actions_actor_created_idx
    on public.owner_actions (actor_id, created_at desc);

alter table public.owner_actions enable row level security;

drop policy if exists owner_actions_select on public.owner_actions;
create policy owner_actions_select
    on public.owner_actions
    for select to authenticated
    using (public.is_owner());

create or replace function public.guard_owner_actions_append_only()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
    raise exception 'owner_actions is append-only; rows cannot be updated, deleted, or truncated.';
end;
$$;

drop trigger if exists trg_guard_owner_actions_append_only on public.owner_actions;
create trigger trg_guard_owner_actions_append_only
    before update or delete on public.owner_actions
    for each row execute function public.guard_owner_actions_append_only();

drop trigger if exists trg_guard_owner_actions_no_truncate on public.owner_actions;
create trigger trg_guard_owner_actions_no_truncate
    before truncate on public.owner_actions
    for each statement execute function public.guard_owner_actions_append_only();

revoke all on public.owner_actions from anon;
revoke insert, update, delete, truncate on public.owner_actions from authenticated;
revoke insert, update, delete, truncate on public.owner_actions from service_role;
grant select on public.owner_actions to authenticated;

-- Append-only writer RPC (mirrors log_export() in 00007_export_log_and_privacy.sql)
create or replace function public.log_owner_action(
    p_action         text,
    p_target_email   text,
    p_target_user_id uuid default null,
    p_metadata       jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if not public.is_owner() then
        raise exception 'Access denied.';
    end if;

    if p_action not in ('add_friend', 'reset_mfa') then
        raise exception 'Invalid owner action.';
    end if;

    insert into public.owner_actions (actor_id, action, target_email, target_user_id, metadata)
    values (auth.uid(), p_action, lower(trim(p_target_email)), p_target_user_id, coalesce(p_metadata, '{}'::jsonb));
end;
$$;

revoke all on function public.log_owner_action(text, text, uuid, jsonb) from public, anon;
grant execute on function public.log_owner_action(text, text, uuid, jsonb) to authenticated;

-- ============================================================================
-- 6. Read-only directory RPC for the owner (no financial data of any kind)
-- ============================================================================
create or replace function public.owner_list_allowed_users()
returns table (
    id             uuid,
    user_id        uuid,
    email          text,
    display_name   text,
    role           text,
    is_owner       boolean,
    account_exists boolean,
    mfa_enrolled   boolean,
    created_at     timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
begin
    if not public.is_owner() then
        raise exception 'Access denied.';
    end if;

    return query
    select a.id,
           coalesce(a.user_id, u.id) as user_id,
           a.email,
           coalesce(c.display_name, a.display_name) as display_name,
           a.role,
           a.is_owner,
           (u.id is not null) as account_exists,
           coalesce(
               exists (
                   select 1
                     from auth.mfa_factors f
                    where f.user_id = u.id
                      and f.status::text = 'verified'
               ),
               false
           ) as mfa_enrolled,
           a.created_at
      from public.allowed_users a
      left join auth.users u
             on u.deleted_at is null
            and (u.id = a.user_id or (a.user_id is null and lower(u.email) = a.email))
      left join public.customers c
             on c.id = u.id
     order by a.is_owner desc, a.role asc, a.created_at asc;
end;
$$;

revoke all on function public.owner_list_allowed_users() from public, anon;
grant execute on function public.owner_list_allowed_users() to authenticated;

-- ============================================================================
-- 7. Hardened MFA & session cleanup RPC (customers only, never owner/auditor)
-- ============================================================================
create or replace function public.owner_clear_customer_sessions(p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_target record;
begin
    if not public.is_owner() then
        raise exception 'Access denied.';
    end if;

    if p_target_user_id is null or p_target_user_id = auth.uid() then
        raise exception 'Access denied.';
    end if;

    select a.id, a.role, a.is_owner
      into v_target
      from public.allowed_users a
     where a.user_id = p_target_user_id;

    if not found or v_target.is_owner or v_target.role <> 'customer' then
        raise exception 'Access denied.';
    end if;

    delete from auth.mfa_factors where user_id = p_target_user_id;
    delete from auth.refresh_tokens where user_id = p_target_user_id::text;
    delete from auth.sessions where user_id = p_target_user_id;
end;
$$;

revoke all on function public.owner_clear_customer_sessions(uuid) from public, anon;
grant execute on function public.owner_clear_customer_sessions(uuid) to authenticated;
