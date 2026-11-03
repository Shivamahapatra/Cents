-- Phase 1A: 00001_initial_schema.sql
-- Cents: Core database schema, allowlist, triggers, and default seeds
-- Note: All monetary amounts stored as bigint paise (1 INR = 100 paise)

-- Enable UUID extension if not already available
create extension if not exists "pgcrypto";

-- 1. Allowed Users (Strict Allowlist: exactly Sneha and Khanak)
create table if not exists public.allowed_users (
    id uuid primary key default gen_random_uuid(),
    email text unique not null,
    role text not null check (role in ('admin', 'auditor')),
    created_at timestamptz not null default now(),
    constraint allowed_users_email_lowercase check (email = lower(email))
);

-- Unique index to enforce one admin and one auditor
create unique index allowed_users_one_per_role on public.allowed_users(role);



-- 2. Helper function: app_role()
-- Extracts the email from JWT, matches against allowed_users, returns 'admin' or 'auditor'
-- Defined with SECURITY DEFINER and fixed search_path to prevent role spoofing
create or replace function public.app_role()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_aal text;
    v_email text;
    v_role text;
begin
    -- Enforce MFA: only aal2 sessions are allowed
    v_aal := coalesce(auth.jwt() ->> 'aal', '');
    if v_aal <> 'aal2' then
        return null;
    end if;
    v_email := lower(coalesce(auth.jwt() ->> 'email', ''));
    if v_email = '' then
        return null;
    end if;
    select role into v_role
    from public.allowed_users
    where email = v_email;
    return v_role;
end;
$$;

-- 3. Registration guard trigger on auth.users
-- Prevents creation of any auth.users row unless email is pre-registered in allowed_users
create or replace function public.guard_allowed_users_registration()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if not exists (
        select 1 from public.allowed_users
        where email = lower(new.email)
    ) then
        raise exception 'Registration rejected: % is not on the Cents allowlist.', new.email;
    end if;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created_guard on auth.users;
create trigger on_auth_user_created_guard
    before insert on auth.users
    for each row
    execute function public.guard_allowed_users_registration();

-- 3b. Email guard on auth.users: emails can never be changed
create or replace function public.guard_auth_email_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if new.email is distinct from old.email then
        raise exception 'Email change rejected: emails are fixed on the Cents allowlist.';
    end if;
    return new;
end;
$$;

drop trigger if exists on_auth_user_email_guard on auth.users;
create trigger on_auth_user_email_guard
    before update of email on auth.users
    for each row
    execute function public.guard_auth_email_change();

-- 3c. Generic updated_at maintenance
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

-- 4. Categories table
create table if not exists public.categories (
    id uuid primary key default gen_random_uuid(),
    parent_id uuid references public.categories(id) on delete restrict,
    name text not null,
    kind text not null check (kind in ('emergency_fund', 'savings', 'expenses', 'investments', 'custom')),
    sort_order integer not null default 0,
    created_at timestamptz not null default now(),
    created_by uuid default auth.uid() references auth.users(id),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz,
    deleted_by uuid references auth.users(id)
);

-- 5. Income table
create table if not exists public.income (
    id uuid primary key default gen_random_uuid(),
    entry_date date not null default current_date,
    amount_paise bigint not null check (amount_paise > 0),
    source text not null,
    client text,
    invoice_number text,
    tds_paise bigint not null default 0 check (tds_paise >= 0),
    note text,
    created_at timestamptz not null default now(),
    created_by uuid default auth.uid() references auth.users(id),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz,
    deleted_by uuid references auth.users(id)
);

-- 6. Transactions table
create table if not exists public.transactions (
    id uuid primary key default gen_random_uuid(),
    entry_date date not null default current_date,
    amount_paise bigint not null check (amount_paise > 0),
    category_id uuid not null references public.categories(id) on delete restrict,
    note text,
    payment_method text,
    tax_flag text not null default 'unsure' check (tax_flag in ('personal', 'business', 'unsure')),
    created_at timestamptz not null default now(),
    created_by uuid default auth.uid() references auth.users(id),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz,
    deleted_by uuid references auth.users(id)
);

-- 7. Goals table (Phase 4 engine foundation)
create table if not exists public.goals (
    id uuid primary key default gen_random_uuid(),
    category_id uuid not null references public.categories(id) on delete restrict,
    month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'), -- Format: YYYY-MM
    limit_paise bigint not null check (limit_paise >= 0),
    goal_type text not null check (goal_type in ('max', 'min')),
    created_at timestamptz not null default now(),
    created_by uuid default auth.uid() references auth.users(id),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz,
    deleted_by uuid references auth.users(id)
);

-- 8. Settings table (Single-row configuration)
create table if not exists public.settings (
    id integer primary key default 1 check (id = 1),
    opening_balance_paise bigint not null default 0,
    balance_floor_paise bigint not null default 1500000, -- ₹15,000 floor in paise
    warning_buffer_paise bigint not null default 500000,  -- ₹5,000 amber buffer in paise
    updated_at timestamptz not null default now(),
    updated_by uuid references auth.users(id)
);

-- 9. CA Notes table (Auditor remarks and owner responses)
create table if not exists public.ca_notes (
    id uuid primary key default gen_random_uuid(),
    transaction_id uuid references public.transactions(id) on delete cascade,
    income_id uuid references public.income(id) on delete cascade,
    body text not null,
    status text not null default 'open' check (status in ('open', 'resolved')),
    author_id uuid not null default auth.uid() references auth.users(id),
    parent_note_id uuid references public.ca_notes(id) on delete cascade,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz,
    deleted_by uuid references auth.users(id),
    constraint ca_notes_target_check check (
        (transaction_id is not null and income_id is null) or
        (transaction_id is null and income_id is not null)
    )
);

-- 10. Attachments table (Receipt & GST bill metadata)
create table if not exists public.attachments (
    id uuid primary key default gen_random_uuid(),
    transaction_id uuid references public.transactions(id) on delete cascade,
    income_id uuid references public.income(id) on delete cascade,
    storage_path text not null,
    file_name text not null,
    created_at timestamptz not null default now(),
    created_by uuid default auth.uid() references auth.users(id),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz,
    deleted_by uuid references auth.users(id),
    constraint attachments_target_check check (
        (transaction_id is not null and income_id is null) or
        (transaction_id is null and income_id is not null)
    )
);

-- 11. Change Log table (Append-only audit ledger)
create table if not exists public.change_log (
    id uuid primary key default gen_random_uuid(),
    table_name text not null,
    row_id text not null,
    action text not null check (action in ('INSERT', 'UPDATE', 'SOFT_DELETE')),
    old_row jsonb,
    new_row jsonb,
    actor_id uuid references auth.users(id),
    at timestamptz not null default now()
);

-- 12. Audit trigger function
create or replace function public.log_ledger_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_action text;
    v_actor uuid;
    v_new jsonb := to_jsonb(NEW);
    v_old jsonb := to_jsonb(OLD);
begin
    if TG_OP = 'INSERT' then
        v_actor := coalesce(
            auth.uid(),
            nullif(v_new->>'created_by', '')::uuid,
            nullif(v_new->>'author_id', '')::uuid
        );
        insert into public.change_log (table_name, row_id, action, old_row, new_row, actor_id, at)
        values (TG_TABLE_NAME, v_new->>'id', 'INSERT', null, v_new, v_actor, now());
        return NEW;
    elsif TG_OP = 'UPDATE' then
        v_actor := coalesce(auth.uid(), nullif(v_new->>'deleted_by', '')::uuid);
        if (v_old->>'deleted_at') is null and (v_new->>'deleted_at') is not null then
            v_action := 'SOFT_DELETE';
        else
            v_action := 'UPDATE';
        end if;
        insert into public.change_log (table_name, row_id, action, old_row, new_row, actor_id, at)
        values (TG_TABLE_NAME, v_new->>'id', v_action, v_old, v_new, v_actor, now());
        return NEW;
    end if;
    return null;
end;
$$;

-- Attach audit triggers to ledger tables
drop trigger if exists trg_audit_categories on public.categories;
create trigger trg_audit_categories after insert or update on public.categories for each row execute function public.log_ledger_change();

drop trigger if exists trg_audit_income on public.income;
create trigger trg_audit_income after insert or update on public.income for each row execute function public.log_ledger_change();

drop trigger if exists trg_audit_transactions on public.transactions;
create trigger trg_audit_transactions after insert or update on public.transactions for each row execute function public.log_ledger_change();

drop trigger if exists trg_audit_goals on public.goals;
create trigger trg_audit_goals after insert or update on public.goals for each row execute function public.log_ledger_change();

drop trigger if exists trg_audit_ca_notes on public.ca_notes;
create trigger trg_audit_ca_notes after insert or update on public.ca_notes for each row execute function public.log_ledger_change();

drop trigger if exists trg_audit_attachments on public.attachments;
create trigger trg_audit_attachments after insert or update on public.attachments for each row execute function public.log_ledger_change();

drop trigger if exists trg_audit_settings on public.settings;
create trigger trg_audit_settings after insert or update on public.settings for each row execute function public.log_ledger_change();

-- updated_at triggers on every table that has an updated_at column
drop trigger if exists trg_updated_at_categories on public.categories;
create trigger trg_updated_at_categories before update on public.categories for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_income on public.income;
create trigger trg_updated_at_income before update on public.income for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_transactions on public.transactions;
create trigger trg_updated_at_transactions before update on public.transactions for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_goals on public.goals;
create trigger trg_updated_at_goals before update on public.goals for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_settings on public.settings;
create trigger trg_updated_at_settings before update on public.settings for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_ca_notes on public.ca_notes;
create trigger trg_updated_at_ca_notes before update on public.ca_notes for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_attachments on public.attachments;
create trigger trg_updated_at_attachments before update on public.attachments for each row execute function public.set_updated_at();

-- Unique category names per parent (case-insensitive, live rows only)
create unique index if not exists categories_unique_name_per_parent
    on public.categories (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name))
    where deleted_at is null;

-- ca_notes: the owner may change status and add replies, never rewrite the auditor's text
create or replace function public.guard_ca_notes_text()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if public.app_role() = 'admin'
       and old.author_id <> auth.uid()
       and (new.body is distinct from old.body or new.author_id is distinct from old.author_id) then
        raise exception 'The owner cannot rewrite the auditor''s note text.';
    end if;
    return new;
end;
$$;

drop trigger if exists trg_guard_ca_notes_text on public.ca_notes;
create trigger trg_guard_ca_notes_text before update on public.ca_notes for each row execute function public.guard_ca_notes_text();

-- 13. Seed default categories (ONLY the 3 defaults: Emergency Fund, Savings, Expenses)
insert into public.categories (name, kind, sort_order)
values
    ('Emergency Fund', 'emergency_fund', 1),
    ('Savings', 'savings', 2),
    ('Expenses', 'expenses', 3)
on conflict do nothing;

-- 14. Seed default settings row
insert into public.settings (id, opening_balance_paise, balance_floor_paise, warning_buffer_paise)
values (1, 0, 1500000, 500000)
on conflict (id) do nothing;

