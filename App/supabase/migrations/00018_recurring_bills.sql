-- 00018: Monthly Recurring Bills & Lazy Idempotent Auto-Posting
-- Safe on Supabase/Vercel free plans: no external cron or service_role required.
-- Posting runs lazily inside the authenticated customer's SECURITY INVOKER session
-- with plain UNIQUE (recurring_rule_id, recurring_due_date) idempotency.

begin;

-- ============================================================================
-- 1. Recurring Rules Table
-- ============================================================================
create table if not exists public.recurring_rules (
    id             uuid primary key default gen_random_uuid(),
    customer_id    uuid not null references public.customers(id) on delete cascade,
    name           text not null check (char_length(trim(name)) between 1 and 100),
    amount_paise   bigint not null check (amount_paise > 0),
    category_id    uuid not null,
    payment_method text check (payment_method is null or char_length(payment_method) <= 40),
    day_of_month   smallint not null check (day_of_month between 1 and 31),
    start_date     date not null default ((now() at time zone 'Asia/Kolkata')::date),
    end_date       date check (end_date is null or end_date >= start_date),
    is_active      boolean not null default true,
    created_at     timestamptz not null default now(),
    created_by     uuid default auth.uid() references auth.users(id),
    updated_at     timestamptz not null default now(),
    deleted_at     timestamptz,
    deleted_by     uuid references auth.users(id),
    constraint recurring_rules_customer_id_unique unique (customer_id, id),
    constraint recurring_rules_category_fk
        foreign key (customer_id, category_id)
        references public.categories (customer_id, id)
        on delete restrict
);

create index if not exists recurring_rules_customer_active_idx
    on public.recurring_rules (customer_id, is_active)
    where deleted_at is null;

-- ============================================================================
-- 2. Guards & Audit Triggers on Recurring Rules
-- ============================================================================
create or replace function public.guard_recurring_rule_category()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_kind       text;
    v_deleted_at timestamptz;
begin
    if tg_op = 'INSERT' or new.category_id is distinct from old.category_id then
        select c.kind, c.deleted_at
          into v_kind, v_deleted_at
          from public.categories c
         where c.id = new.category_id
           and c.customer_id = new.customer_id;

        if not found or v_deleted_at is not null then
            raise exception 'That category is archived or does not exist. Choose another.';
        end if;
        if v_kind in ('savings', 'emergency_fund') then
            raise exception 'Savings and Emergency Fund are calculated for you, not logged. Choose a spending category.';
        end if;
    end if;
    return new;
end;
$$;

drop trigger if exists trg_recurring_rules_category_guard on public.recurring_rules;
create trigger trg_recurring_rules_category_guard
    before insert or update on public.recurring_rules
    for each row execute function public.guard_recurring_rule_category();

drop trigger if exists trg_recurring_rules_guard_created on public.recurring_rules;
create trigger trg_recurring_rules_guard_created
    before update on public.recurring_rules
    for each row execute function public.guard_created_fields();

drop trigger if exists trg_recurring_rules_updated_at on public.recurring_rules;
create trigger trg_recurring_rules_updated_at
    before update on public.recurring_rules
    for each row execute function public.set_updated_at();

drop trigger if exists trg_audit_recurring_rules on public.recurring_rules;
create trigger trg_audit_recurring_rules
    after insert or update on public.recurring_rules
    for each row execute function public.log_ledger_change();

-- ============================================================================
-- 3. Strict Row Level Security & Column Privileges on recurring_rules
-- ============================================================================
alter table public.recurring_rules enable row level security;

drop policy if exists recurring_rules_select on public.recurring_rules;
create policy recurring_rules_select on public.recurring_rules
    for select to authenticated
    using (public.own_customer(customer_id) or public.ca_can_view(customer_id));

drop policy if exists recurring_rules_insert on public.recurring_rules;
create policy recurring_rules_insert on public.recurring_rules
    for insert to authenticated
    with check (public.own_customer(customer_id));

drop policy if exists recurring_rules_update on public.recurring_rules;
create policy recurring_rules_update on public.recurring_rules
    for update to authenticated
    using (public.own_customer(customer_id))
    with check (public.own_customer(customer_id));

revoke all on table public.recurring_rules from public, anon;
grant select, insert, update on table public.recurring_rules to authenticated;
revoke delete, truncate on table public.recurring_rules from authenticated;

-- ============================================================================
-- 4. Link Posted Expenses Back to Recurring Rules (Idempotent & Soft-Delete Safe)
-- ============================================================================
alter table public.transactions add column if not exists recurring_rule_id uuid;
alter table public.transactions add column if not exists recurring_due_date date;

alter table public.transactions drop constraint if exists transactions_recurring_pair_check;
alter table public.transactions add constraint transactions_recurring_pair_check
    check ((recurring_rule_id is null) = (recurring_due_date is null));

alter table public.transactions drop constraint if exists transactions_recurring_rule_fk;
alter table public.transactions add constraint transactions_recurring_rule_fk
    foreign key (customer_id, recurring_rule_id)
    references public.recurring_rules (customer_id, id)
    on delete set null;

-- Plain UNIQUE constraint (NULLs are distinct in Postgres so manual expenses are unaffected).
-- Because soft-deleted rows remain in transactions, a deleted recurring occurrence can NEVER repost.
alter table public.transactions drop constraint if exists transactions_recurring_rule_due_unique;
alter table public.transactions add constraint transactions_recurring_rule_due_unique
    unique (recurring_rule_id, recurring_due_date);

create index if not exists transactions_customer_recurring_due_idx
    on public.transactions (customer_id, recurring_rule_id, recurring_due_date)
    where recurring_rule_id is not null;

-- ============================================================================
-- 5. Idempotent Lazy Catch-Up Posting RPC (SECURITY INVOKER)
-- ============================================================================
create or replace function public.post_due_recurring_bills(
    p_today date default null
)
returns integer
language plpgsql
volatile
security invoker
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
    v_role           text;
    v_cust           uuid;
    v_today          date;
    v_tracking_start date;
    v_rule           record;
    v_first_month    date;
    v_last_date      date;
    v_last_month     date;
    v_month          date;
    v_month_end      date;
    v_last_day       int;
    v_due_date       date;
    v_inserted       integer := 0;
begin
    v_role := public.app_role();
    v_cust := auth.uid();
    if v_role <> 'customer' or v_cust is null then
        return 0;
    end if;

    v_today := coalesce(p_today, (now() at time zone 'Asia/Kolkata')::date);

    select st.tracking_start_month
      into v_tracking_start
      from public.settings st
     where st.customer_id = v_cust;

    if not found or v_tracking_start is null then
        return 0;
    end if;

    for v_rule in
        select r.id,
               r.name,
               r.amount_paise,
               r.category_id,
               r.payment_method,
               r.day_of_month,
               r.start_date,
               r.end_date
          from public.recurring_rules r
          join public.categories c
            on c.id = r.category_id
           and c.customer_id = r.customer_id
         where r.customer_id = v_cust
           and r.is_active = true
           and r.deleted_at is null
           and c.deleted_at is null
           and c.kind not in ('savings', 'emergency_fund')
         order by r.created_at asc, r.id asc
    loop
        v_last_date := least(v_today, coalesce(v_rule.end_date, v_today));
        if v_last_date < v_rule.start_date or v_last_date < v_tracking_start then
            continue;
        end if;

        v_first_month := greatest(
            date_trunc('month', v_rule.start_date)::date,
            date_trunc('month', v_tracking_start)::date
        );
        v_last_month := date_trunc('month', v_last_date)::date;

        v_month := v_first_month;
        while v_month <= v_last_month loop
            v_month_end := (v_month + interval '1 month')::date;
            v_last_day := extract(day from (v_month_end - interval '1 day'))::int;
            v_due_date := (v_month + (least(v_rule.day_of_month, v_last_day) - 1) * interval '1 day')::date;

            if v_due_date >= v_tracking_start
               and v_due_date >= v_rule.start_date
               and v_due_date <= v_last_date then
                -- Skip this calendar month if any occurrence (even soft-deleted or edited day) already posted.
                if not exists (
                    select 1
                      from public.transactions t
                     where t.customer_id = v_cust
                       and t.recurring_rule_id = v_rule.id
                       and t.recurring_due_date >= v_month
                       and t.recurring_due_date < v_month_end
                ) then
                    insert into public.transactions (
                        customer_id,
                        entry_date,
                        amount_paise,
                        category_id,
                        note,
                        payment_method,
                        tax_flag,
                        from_emergency,
                        created_by,
                        recurring_rule_id,
                        recurring_due_date
                    )
                    values (
                        v_cust,
                        v_due_date,
                        v_rule.amount_paise,
                        v_rule.category_id,
                        v_rule.name,
                        v_rule.payment_method,
                        'unsure',
                        false,
                        v_cust,
                        v_rule.id,
                        v_due_date
                    )
                    on conflict (recurring_rule_id, recurring_due_date) do nothing;

                    if found then
                        v_inserted := v_inserted + 1;
                    end if;
                end if;
            end if;

            v_month := v_month_end;
        end loop;
    end loop;

    return v_inserted;
end;
$$;

revoke all on function public.post_due_recurring_bills(date) from public, anon;
grant execute on function public.post_due_recurring_bills(date) to authenticated;

-- ============================================================================
-- 6. Privilege & RLS Verification Assertions (rolls back migration on failure)
-- ============================================================================
do $$
begin
    if not has_function_privilege('authenticated', 'public.post_due_recurring_bills(date)', 'EXECUTE') then
        raise exception 'Expected authenticated role to execute public.post_due_recurring_bills(date)';
    end if;
    if has_function_privilege('anon', 'public.post_due_recurring_bills(date)', 'EXECUTE') then
        raise exception 'Expected anon role NOT to execute public.post_due_recurring_bills(date)';
    end if;
    if has_function_privilege('public', 'public.post_due_recurring_bills(date)', 'EXECUTE') then
        raise exception 'Expected public role NOT to execute public.post_due_recurring_bills(date)';
    end if;

    if not has_table_privilege('authenticated', 'public.recurring_rules', 'SELECT, INSERT, UPDATE') then
        raise exception 'Expected authenticated role to have SELECT, INSERT, UPDATE on public.recurring_rules';
    end if;
    if has_table_privilege('authenticated', 'public.recurring_rules', 'DELETE')
       or has_table_privilege('authenticated', 'public.recurring_rules', 'TRUNCATE') then
        raise exception 'Expected authenticated role NOT to have DELETE or TRUNCATE on public.recurring_rules';
    end if;
    if has_table_privilege('anon', 'public.recurring_rules', 'SELECT') then
        raise exception 'Expected anon role NOT to access public.recurring_rules';
    end if;
    if not exists (
        select 1
          from pg_class cls
          join pg_namespace ns on ns.oid = cls.relnamespace
         where ns.nspname = 'public'
           and cls.relname = 'recurring_rules'
           and cls.relrowsecurity = true
    ) then
        raise exception 'Expected RLS to be enabled on public.recurring_rules';
    end if;
end;
$$;

commit;
