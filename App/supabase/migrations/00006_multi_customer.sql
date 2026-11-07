-- Phase M1: 00006_multi_customer.sql
-- Cents becomes ONE auditor (the CA) + MANY customers, each with a private ledger.
-- Run AFTER 00001 to 00005, once only, and only on an EMPTY ledger:
-- run the Cents test-data cleanup script first (it empties income, transactions, notes, goals, log).
--
-- What this does
--   * roles become 'customer' (many) and 'auditor' (exactly one); the old 'admin' becomes 'customer'
--   * customer_id on every ledger table (customer_id = that customer's login id)
--   * composite foreign keys, so a row can never point at another customer's category/entry/note
--   * the CA can read a customer's data ONLY if that customer has switched on "share with CA"
--   * balance_summary / period_totals take a customer id (customers can only ask about themselves)
--   * every new customer automatically gets settings and the 3 default buckets
-- Not run on a database with data: it stops with a clear message instead.

-- ============================================================================
-- 0. Safety check
-- ============================================================================
do $$
begin
    if exists (select 1 from public.income)
       or exists (select 1 from public.transactions)
       or exists (select 1 from public.ca_notes)
       or exists (select 1 from public.attachments)
       or exists (select 1 from public.goals) then
        raise exception 'Ledger tables are not empty. Run the Cents test-data cleanup script first, then run this migration.';
    end if;
end $$;

-- the old single-owner rows are replaced by per-customer ones
truncate table public.change_log;
delete from public.categories;
delete from public.settings;

-- ============================================================================
-- 1. allowed_users: roles, link to the login, display name
-- ============================================================================
drop index if exists public.allowed_users_one_per_role;
alter table public.allowed_users drop constraint if exists allowed_users_role_check;
update public.allowed_users set role = 'customer' where role = 'admin';
alter table public.allowed_users
    add constraint allowed_users_role_check check (role in ('customer', 'auditor'));
alter table public.allowed_users
    add column user_id uuid unique references auth.users (id) on delete set null,
    add column display_name text check (display_name is null or char_length(display_name) between 1 and 60);
create unique index allowed_users_one_auditor on public.allowed_users (role) where role = 'auditor';
update public.allowed_users a set user_id = u.id from auth.users u where lower(u.email) = a.email;

-- ============================================================================
-- 2. customers (one row per customer; id = the customer's login id)
-- ============================================================================
create table public.customers (
    id            uuid primary key references auth.users (id),
    display_name  text not null check (char_length(display_name) between 1 and 60),
    share_with_ca boolean not null default false,
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now()
);
create trigger trg_updated_at_customers before update on public.customers
    for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. Identity helpers (MFA-verified, matched by login id, never by email text)
-- ============================================================================
create or replace function public.app_role()
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
    v_role text;
begin
    if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' or auth.uid() is null then
        return null;
    end if;
    select a.role into v_role from public.allowed_users a where a.user_id = auth.uid();
    return v_role;
end;
$$;

create or replace function public.own_customer(p_customer uuid)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
    select coalesce(public.app_role() = 'customer' and p_customer = auth.uid(), false);
$$;

create or replace function public.ca_can_view(p_customer uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select coalesce(
        public.app_role() = 'auditor'
        and exists (select 1 from public.customers c where c.id = p_customer and c.share_with_ca),
        false);
$$;

-- ============================================================================
-- 4. customer_id on every table
-- ============================================================================
alter table public.change_log add column customer_id uuid not null;
create index change_log_customer_idx on public.change_log (customer_id, at);

alter table public.categories   add column customer_id uuid not null default auth.uid() references public.customers (id);
alter table public.income       add column customer_id uuid not null default auth.uid() references public.customers (id);
alter table public.transactions add column customer_id uuid not null default auth.uid() references public.customers (id);
alter table public.goals        add column customer_id uuid not null default auth.uid() references public.customers (id);
alter table public.attachments  add column customer_id uuid not null default auth.uid() references public.customers (id);
alter table public.ca_notes     add column customer_id uuid not null references public.customers (id);

-- settings: one row per customer instead of the single id = 1 row
alter table public.settings drop constraint settings_pkey;
alter table public.settings drop column id;
alter table public.settings add column customer_id uuid primary key references public.customers (id);

-- ============================================================================
-- 5. Composite keys: a row can only point at rows of the SAME customer
-- ============================================================================
alter table public.categories   add constraint categories_customer_id_id_key   unique (customer_id, id);
alter table public.transactions add constraint transactions_customer_id_id_key unique (customer_id, id);
alter table public.income       add constraint income_customer_id_id_key       unique (customer_id, id);
alter table public.ca_notes     add constraint ca_notes_customer_id_id_key     unique (customer_id, id);

alter table public.categories drop constraint categories_parent_id_fkey;
alter table public.categories add constraint categories_parent_fk
    foreign key (customer_id, parent_id) references public.categories (customer_id, id) on delete restrict;

alter table public.transactions drop constraint transactions_category_id_fkey;
alter table public.transactions add constraint transactions_category_fk
    foreign key (customer_id, category_id) references public.categories (customer_id, id) on delete restrict;

alter table public.goals drop constraint goals_category_id_fkey;
alter table public.goals add constraint goals_category_fk
    foreign key (customer_id, category_id) references public.categories (customer_id, id) on delete restrict;

alter table public.ca_notes drop constraint ca_notes_transaction_id_fkey;
alter table public.ca_notes drop constraint ca_notes_income_id_fkey;
alter table public.ca_notes drop constraint ca_notes_parent_note_id_fkey;
alter table public.ca_notes add constraint ca_notes_transaction_fk
    foreign key (customer_id, transaction_id) references public.transactions (customer_id, id) on delete cascade;
alter table public.ca_notes add constraint ca_notes_income_fk
    foreign key (customer_id, income_id) references public.income (customer_id, id) on delete cascade;
alter table public.ca_notes add constraint ca_notes_parent_fk
    foreign key (customer_id, parent_note_id) references public.ca_notes (customer_id, id) on delete cascade;

alter table public.attachments drop constraint attachments_transaction_id_fkey;
alter table public.attachments drop constraint attachments_income_id_fkey;
alter table public.attachments add constraint attachments_transaction_fk
    foreign key (customer_id, transaction_id) references public.transactions (customer_id, id) on delete cascade;
alter table public.attachments add constraint attachments_income_fk
    foreign key (customer_id, income_id) references public.income (customer_id, id) on delete cascade;

-- ============================================================================
-- 6. Indexes (per customer)
-- ============================================================================
drop index if exists public.categories_unique_name_per_parent;
create unique index categories_unique_name_per_parent
    on public.categories (customer_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name))
    where deleted_at is null;

drop index if exists public.income_entry_date_idx;
drop index if exists public.transactions_entry_date_idx;
create index income_customer_date_idx       on public.income (customer_id, entry_date)       where deleted_at is null;
create index transactions_customer_date_idx on public.transactions (customer_id, entry_date) where deleted_at is null;

-- ============================================================================
-- 7. Audit log, guards and triggers updated for customers
-- ============================================================================
create or replace function public.log_ledger_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_action text;
    v_actor  uuid;
    v_new    jsonb := to_jsonb(NEW);
    v_old    jsonb := to_jsonb(OLD);
    v_cust   uuid;
    v_row    text;
begin
    v_cust := coalesce((v_new ->> 'customer_id')::uuid, (v_new ->> 'id')::uuid);
    v_row  := coalesce(v_new ->> 'id', v_new ->> 'customer_id');

    if TG_OP = 'INSERT' then
        v_actor := coalesce(auth.uid(), nullif(v_new ->> 'created_by', '')::uuid, nullif(v_new ->> 'author_id', '')::uuid);
        insert into public.change_log (table_name, row_id, action, old_row, new_row, actor_id, customer_id, at)
        values (TG_TABLE_NAME, v_row, 'INSERT', null, v_new, v_actor, v_cust, now());
        return NEW;
    elsif TG_OP = 'UPDATE' then
        v_actor := coalesce(auth.uid(), nullif(v_new ->> 'deleted_by', '')::uuid);
        if (v_old ->> 'deleted_at') is null and (v_new ->> 'deleted_at') is not null then
            v_action := 'SOFT_DELETE';
        else
            v_action := 'UPDATE';
        end if;
        insert into public.change_log (table_name, row_id, action, old_row, new_row, actor_id, customer_id, at)
        values (TG_TABLE_NAME, v_row, v_action, v_old, v_new, v_actor, v_cust, now());
        return NEW;
    end if;
    return null;
end;
$$;

-- sharing with the CA is itself an audited action
create trigger trg_audit_customers after insert or update on public.customers
    for each row execute function public.log_ledger_change();

-- spending rules now work per customer
create or replace function public.guard_transaction_rules()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_kind   text;
    v_target bigint;
    v_used   bigint;
    v_left   bigint;
begin
    if tg_op = 'INSERT' or new.category_id is distinct from old.category_id then
        select c.kind into v_kind from public.categories c where c.id = new.category_id and c.customer_id = new.customer_id;
        if v_kind in ('savings', 'emergency_fund') then
            raise exception 'Savings and Emergency Fund are calculated for you, not logged. Choose a spending category.';
        end if;
    end if;

    if new.from_emergency and new.deleted_at is null then
        select s.emergency_target_paise into v_target
          from public.settings s where s.customer_id = new.customer_id for update;

        select coalesce(sum(t.amount_paise), 0) into v_used
          from public.transactions t
         where t.customer_id = new.customer_id
           and t.from_emergency
           and t.deleted_at is null
           and t.id <> new.id
           and date_trunc('month', t.entry_date::timestamp) = date_trunc('month', new.entry_date::timestamp);

        if v_used + new.amount_paise > v_target then
            v_left := greatest(v_target - v_used, 0);
            raise exception 'Only ₹% is left in the emergency fund for that month. Log the rest as a normal spend.',
                round(v_left / 100.0, 2);
        end if;
    end if;
    return new;
end;
$$;

-- notes: customers may only change the STATUS of the auditor's notes
create or replace function public.guard_ca_notes_text()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if public.app_role() is not null then
        if new.author_id      is distinct from old.author_id
           or new.customer_id    is distinct from old.customer_id
           or new.transaction_id is distinct from old.transaction_id
           or new.income_id      is distinct from old.income_id
           or new.parent_note_id is distinct from old.parent_note_id
           or new.created_at     is distinct from old.created_at then
            raise exception 'A note''s author, owner, target and creation time can never be changed.';
        end if;

        if public.app_role() = 'customer' and old.author_id is distinct from auth.uid() then
            if new.body is distinct from old.body
               or new.deleted_at is distinct from old.deleted_at
               or new.deleted_by is distinct from old.deleted_by then
                raise exception 'You cannot edit or hide the auditor''s notes (status changes only).';
            end if;
        end if;
    end if;
    return new;
end;
$$;

-- created_at, created_by and customer_id are write-once
create or replace function public.guard_created_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if public.app_role() is not null then
        if new.created_at is distinct from old.created_at
           or (to_jsonb(new) ->> 'created_by')  is distinct from (to_jsonb(old) ->> 'created_by')
           or (to_jsonb(new) ->> 'customer_id') is distinct from (to_jsonb(old) ->> 'customer_id') then
            raise exception 'created_at, created_by and the owner cannot be changed.';
        end if;
    end if;
    return new;
end;
$$;

-- the three default buckets cannot be archived, moved or re-typed
create or replace function public.guard_default_categories()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if public.app_role() is not null
       and old.parent_id is null
       and old.kind in ('emergency_fund', 'savings', 'expenses')
       and (new.deleted_at is not null or new.kind is distinct from old.kind or new.parent_id is distinct from old.parent_id) then
        raise exception 'The default buckets cannot be archived, moved or changed.';
    end if;
    return new;
end;
$$;
drop trigger if exists trg_guard_default_categories on public.categories;
create trigger trg_guard_default_categories before update on public.categories
    for each row execute function public.guard_default_categories();

-- ============================================================================
-- 8. New customers are set up automatically
-- ============================================================================
create or replace function public.provision_customer(p_user uuid, p_name text, p_share boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    insert into public.customers (id, display_name, share_with_ca)
    values (p_user, coalesce(nullif(trim(p_name), ''), 'Customer'), p_share)
    on conflict (id) do nothing;

    insert into public.settings (customer_id) values (p_user) on conflict do nothing;

    insert into public.categories (customer_id, name, kind, sort_order, created_by)
    values (p_user, 'Emergency Fund', 'emergency_fund', 1, p_user),
           (p_user, 'Savings',        'savings',        2, p_user),
           (p_user, 'Expenses',       'expenses',       3, p_user)
    on conflict do nothing;
end;
$$;
revoke all on function public.provision_customer(uuid, text, boolean) from public, anon, authenticated;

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
    end if;
    return new;
end;
$$;
drop trigger if exists on_auth_user_created_provision on auth.users;
create trigger on_auth_user_created_provision
    after insert on auth.users
    for each row execute function public.on_auth_user_created_provision();

-- customers that already exist (the original owner) are set up now, sharing ON as before
do $$
declare
    r record;
begin
    for r in select a.user_id, coalesce(a.display_name, split_part(a.email, '@', 1)) as nm
               from public.allowed_users a
              where a.role = 'customer' and a.user_id is not null loop
        perform public.provision_customer(r.user_id, r.nm, true);
    end loop;
end $$;

-- ============================================================================
-- 9. Summary functions now take a customer
-- ============================================================================
drop function if exists public.balance_summary(date, date);
drop function if exists public.period_totals(date, date);

create or replace function public.balance_summary(p_month date, p_customer_id uuid default null, p_today date default null)
returns table (
    month_start                 date,
    tracking_start              date,
    month_closed                boolean,
    total_paise                 bigint,
    reserve_paise               bigint,
    usable_paise                bigint,
    month_income_paise          bigint,
    month_spend_paise           bigint,
    month_emergency_paise       bigint,
    reserve_funding_paise       bigint,
    projected_savings_paise     bigint,
    refill_due_paise            bigint,
    savings_after_refill_paise  bigint,
    floor_paise                 bigint,
    floor_basis_used            text,
    floor_balance_paise         bigint,
    safe_to_spend_paise         bigint,
    floor_status                text
)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
    v_role       text;
    v_cust       uuid;
    v_start      date;
    v_end        date;
    v_today      date;
    v_s          record;
    v_inc_all    bigint;
    v_spend_all  bigint;
    v_inc_m      bigint;
    v_spend_m    bigint;
    v_emg_m      bigint;
    v_closed     boolean;
    v_reserve    bigint;
    v_total      bigint;
    v_usable     bigint;
    v_funding    bigint;
    v_proj       bigint;
    v_floor_bal  bigint;
    v_status     text;
begin
    v_role := public.app_role();
    if v_role is null or p_month is null then
        return;
    end if;
    v_cust := coalesce(p_customer_id, auth.uid());
    if v_role = 'customer' and v_cust is distinct from auth.uid() then
        raise exception 'Access denied: customers can only view their own summary.';
    end if;

    v_start := p_month - (extract(day from p_month)::int - 1);
    v_end   := (v_start + interval '1 month')::date;
    v_today := coalesce(p_today, (now() at time zone 'Asia/Kolkata')::date);

    select * into v_s from public.settings st where st.customer_id = v_cust;
    if not found or v_s.tracking_start_month is null or v_start < v_s.tracking_start_month then
        return;
    end if;

    select coalesce(sum(i.amount_paise - i.tds_paise), 0) into v_inc_all
      from public.income i
     where i.customer_id = v_cust and i.deleted_at is null
       and i.entry_date >= v_s.tracking_start_month and i.entry_date < v_end;

    select coalesce(sum(t.amount_paise), 0) into v_spend_all
      from public.transactions t
     where t.customer_id = v_cust and t.deleted_at is null
       and t.entry_date >= v_s.tracking_start_month and t.entry_date < v_end;

    select coalesce(sum(i.amount_paise - i.tds_paise), 0) into v_inc_m
      from public.income i
     where i.customer_id = v_cust and i.deleted_at is null
       and i.entry_date >= v_start and i.entry_date < v_end;

    select coalesce(sum(t.amount_paise) filter (where not t.from_emergency), 0),
           coalesce(sum(t.amount_paise) filter (where t.from_emergency), 0)
      into v_spend_m, v_emg_m
      from public.transactions t
     where t.customer_id = v_cust and t.deleted_at is null
       and t.entry_date >= v_start and t.entry_date < v_end;

    v_closed  := v_end <= v_today;
    v_reserve := case when v_closed then v_s.emergency_target_paise
                      else greatest(v_s.emergency_target_paise - v_emg_m, 0) end;
    v_total   := v_s.opening_balance_paise + v_inc_all - v_spend_all;
    v_usable  := v_total - v_reserve;
    v_funding := case when v_start = v_s.tracking_start_month then v_s.emergency_target_paise else 0 end;
    v_proj    := v_inc_m - v_spend_m - v_funding;
    v_floor_bal := case when v_s.floor_basis = 'usable' then v_usable else v_total end;
    v_status  := case when v_floor_bal < v_s.balance_floor_paise then 'breach'
                      when v_floor_bal < v_s.balance_floor_paise + v_s.warning_buffer_paise then 'warning'
                      else 'ok' end;

    return query select
        v_start, v_s.tracking_start_month, v_closed,
        v_total, v_reserve, v_usable,
        v_inc_m, v_spend_m, v_emg_m,
        v_funding, v_proj,
        v_emg_m, v_proj - v_emg_m,
        v_s.balance_floor_paise, v_s.floor_basis::text, v_floor_bal,
        v_floor_bal - v_s.balance_floor_paise, v_status;
end;
$$;

create or replace function public.period_totals(p_from date, p_to date, p_customer_id uuid default null)
returns table (
    entry_kind   text,
    tax_flag     text,
    category_id  uuid,
    entries      bigint,
    gross_paise  bigint,
    tds_paise    bigint,
    net_paise    bigint
)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
    v_role text;
    v_cust uuid;
begin
    v_role := public.app_role();
    if v_role is null then
        return;
    end if;
    v_cust := coalesce(p_customer_id, auth.uid());
    if v_role = 'customer' and v_cust is distinct from auth.uid() then
        raise exception 'Access denied: customers can only view their own totals.';
    end if;

    return query
    select 'income'::text, i.tax_flag, null::uuid, count(*)::bigint,
           coalesce(sum(i.amount_paise), 0)::bigint,
           coalesce(sum(i.tds_paise), 0)::bigint,
           coalesce(sum(i.amount_paise - i.tds_paise), 0)::bigint
      from public.income i
     where i.customer_id = v_cust and i.deleted_at is null and i.entry_date between p_from and p_to
     group by i.tax_flag
    union all
    select 'spend'::text, t.tax_flag, t.category_id, count(*)::bigint,
           coalesce(sum(t.amount_paise), 0)::bigint, 0::bigint,
           coalesce(sum(t.amount_paise), 0)::bigint
      from public.transactions t
     where t.customer_id = v_cust and t.deleted_at is null and t.entry_date between p_from and p_to
     group by t.tax_flag, t.category_id;
end;
$$;

revoke all on function public.balance_summary(date, uuid, date) from public, anon;
grant execute on function public.balance_summary(date, uuid, date) to authenticated;
revoke all on function public.period_totals(date, date, uuid) from public, anon;
grant execute on function public.period_totals(date, date, uuid) to authenticated;

-- ============================================================================
-- 10. Row Level Security: each customer sees only their own rows;
--     the auditor sees only customers who share with her
-- ============================================================================
do $$
declare
    r record;
begin
    for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
        execute format('drop policy %I on public.%I', r.policyname, r.tablename);
    end loop;
end $$;

alter table public.customers enable row level security;

-- the allowlist: everyone sees only their own row (nobody sees other people's emails)
create policy allowed_users_own_row on public.allowed_users
    for select to authenticated
    using (user_id = auth.uid() and public.app_role() is not null);

-- customers: see own row (or shared rows as auditor); change only name and sharing, only on your own row
create policy customers_select on public.customers
    for select to authenticated
    using (public.own_customer(id) or public.ca_can_view(id));
create policy customers_update_own on public.customers
    for update to authenticated
    using (public.own_customer(id))
    with check (public.own_customer(id));

-- the ledger tables
create policy categories_select on public.categories for select to authenticated
    using (public.own_customer(customer_id) or public.ca_can_view(customer_id));
create policy categories_insert on public.categories for insert to authenticated
    with check (public.own_customer(customer_id));
create policy categories_update on public.categories for update to authenticated
    using (public.own_customer(customer_id)) with check (public.own_customer(customer_id));

create policy income_select on public.income for select to authenticated
    using (public.own_customer(customer_id) or public.ca_can_view(customer_id));
create policy income_insert on public.income for insert to authenticated
    with check (public.own_customer(customer_id));
create policy income_update on public.income for update to authenticated
    using (public.own_customer(customer_id)) with check (public.own_customer(customer_id));

create policy transactions_select on public.transactions for select to authenticated
    using (public.own_customer(customer_id) or public.ca_can_view(customer_id));
create policy transactions_insert on public.transactions for insert to authenticated
    with check (public.own_customer(customer_id));
create policy transactions_update on public.transactions for update to authenticated
    using (public.own_customer(customer_id)) with check (public.own_customer(customer_id));

create policy goals_select on public.goals for select to authenticated
    using (public.own_customer(customer_id) or public.ca_can_view(customer_id));
create policy goals_insert on public.goals for insert to authenticated
    with check (public.own_customer(customer_id));
create policy goals_update on public.goals for update to authenticated
    using (public.own_customer(customer_id)) with check (public.own_customer(customer_id));

create policy attachments_select on public.attachments for select to authenticated
    using (public.own_customer(customer_id) or public.ca_can_view(customer_id));
create policy attachments_insert on public.attachments for insert to authenticated
    with check (public.own_customer(customer_id));
create policy attachments_update on public.attachments for update to authenticated
    using (public.own_customer(customer_id)) with check (public.own_customer(customer_id));

-- settings: one row per customer, seeded automatically, editable only by that customer
create policy settings_select on public.settings for select to authenticated
    using (public.own_customer(customer_id) or public.ca_can_view(customer_id));
create policy settings_update on public.settings for update to authenticated
    using (public.own_customer(customer_id)) with check (public.own_customer(customer_id));

-- notes
create policy ca_notes_select on public.ca_notes for select to authenticated
    using (public.own_customer(customer_id) or public.ca_can_view(customer_id));
create policy ca_notes_insert on public.ca_notes for insert to authenticated
    with check (author_id = auth.uid() and (public.own_customer(customer_id) or public.ca_can_view(customer_id)));
create policy ca_notes_customer_update on public.ca_notes for update to authenticated
    using (public.own_customer(customer_id)) with check (public.own_customer(customer_id));
create policy ca_notes_auditor_update_own on public.ca_notes for update to authenticated
    using (public.ca_can_view(customer_id) and author_id = auth.uid())
    with check (public.ca_can_view(customer_id) and author_id = auth.uid());

-- change log: read-only
create policy change_log_select on public.change_log for select to authenticated
    using (public.own_customer(customer_id) or public.ca_can_view(customer_id));

-- ============================================================================
-- 11. Privileges
-- ============================================================================
revoke all on public.customers from anon;
revoke insert, delete, truncate, update on public.customers from authenticated;
grant update (display_name, share_with_ca) on public.customers to authenticated;
revoke insert, delete, truncate on public.settings from authenticated;
