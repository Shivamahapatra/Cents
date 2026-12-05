-- 00019: Two-way Lendings & Borrowings + balance_summary lending cash flows
-- Keeps balance_summary's exact 19 output columns, income/spending totals,
-- emergency reserve, and floor logic unchanged.
-- Lending cash flows adjust total_paise, usable_paise, safe_to_spend_paise,
-- and month_opening_paise so closing(N) = opening(N+1) stays exact.

begin;

-- ============================================================================
-- 1. Lendings Table (two-way: 'lent' = they owe me, 'borrowed' = I owe them)
-- ============================================================================
create table if not exists public.lendings (
    id           uuid primary key default gen_random_uuid(),
    customer_id  uuid not null references public.customers(id) on delete cascade,
    direction    text not null check (direction in ('lent', 'borrowed')),
    person_name  text not null check (char_length(trim(person_name)) between 1 and 80),
    amount_paise bigint not null check (amount_paise > 0),
    entry_date   date not null default ((now() at time zone 'Asia/Kolkata')::date),
    due_date     date check (due_date is null or due_date >= entry_date),
    note         text check (note is null or char_length(note) <= 500),
    status       text not null default 'open' check (status in ('open', 'settled')),
    settled_at   timestamptz,
    settled_date date,
    created_at   timestamptz not null default now(),
    created_by   uuid default auth.uid() references auth.users(id),
    updated_at   timestamptz not null default now(),
    deleted_at   timestamptz,
    deleted_by   uuid references auth.users(id),
    constraint lendings_settled_pair_check check (
        (status = 'open' and settled_at is null and settled_date is null)
        or
        (status = 'settled' and settled_at is not null and settled_date is not null and settled_date >= entry_date)
    )
);

create index if not exists lendings_customer_status_idx
    on public.lendings (customer_id, status, direction)
    where deleted_at is null;

create index if not exists lendings_customer_entry_date_idx
    on public.lendings (customer_id, entry_date)
    where deleted_at is null;

create index if not exists lendings_customer_settled_date_idx
    on public.lendings (customer_id, settled_date)
    where deleted_at is null and status = 'settled';

-- ============================================================================
-- 2. Guards & Audit Triggers on lendings
-- ============================================================================
drop trigger if exists trg_lendings_guard_created on public.lendings;
create trigger trg_lendings_guard_created
    before update on public.lendings
    for each row execute function public.guard_created_fields();

drop trigger if exists trg_lendings_updated_at on public.lendings;
create trigger trg_lendings_updated_at
    before update on public.lendings
    for each row execute function public.set_updated_at();

drop trigger if exists trg_audit_lendings on public.lendings;
create trigger trg_audit_lendings
    after insert or update on public.lendings
    for each row execute function public.log_ledger_change();

-- ============================================================================
-- 3. Strict Row Level Security & Privileges on lendings
-- ============================================================================
alter table public.lendings enable row level security;

drop policy if exists lendings_select on public.lendings;
create policy lendings_select on public.lendings
    for select to authenticated
    using (public.own_customer(customer_id) or public.ca_can_view(customer_id));

drop policy if exists lendings_insert on public.lendings;
create policy lendings_insert on public.lendings
    for insert to authenticated
    with check (public.own_customer(customer_id));

drop policy if exists lendings_update on public.lendings;
create policy lendings_update on public.lendings
    for update to authenticated
    using (public.own_customer(customer_id))
    with check (public.own_customer(customer_id));

revoke all on table public.lendings from public, anon;
grant select, insert, update on table public.lendings to authenticated;
revoke delete, truncate on table public.lendings from authenticated;

-- ============================================================================
-- 4. Recreate balance_summary preserving all 19 columns + existing formulas,
--    incorporating active lending & settlement cash flows into balance/carry-over
-- ============================================================================
create or replace function public.balance_summary(
    p_month       date,
    p_customer_id uuid default null,
    p_today       date default null
)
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
    floor_status                text,
    month_opening_paise         bigint
)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
    v_role          text;
    v_cust          uuid;
    v_start         date;
    v_end           date;
    v_today         date;
    v_s             record;
    v_inc_all       bigint;
    v_spend_all     bigint;
    v_inc_m         bigint;
    v_spend_m       bigint;
    v_emg_m         bigint;
    v_lend_all      bigint;
    v_lend_m        bigint;
    v_closed        boolean;
    v_reserve       bigint;
    v_total         bigint;
    v_usable        bigint;
    v_funding       bigint;
    v_proj          bigint;
    v_floor_bal     bigint;
    v_status        text;
    v_month_opening bigint;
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

    -- Lending cash flows:
    --   borrowed on entry_date  -> +amount_paise; lent on entry_date   -> -amount_paise
    --   lent on settled_date    -> +amount_paise; borrowed settled     -> -amount_paise
    select coalesce(sum(
               case
                   when l.entry_date >= v_s.tracking_start_month and l.entry_date < v_end then
                       case when l.direction = 'borrowed' then l.amount_paise else -l.amount_paise end
                   else 0
               end
               +
               case
                   when l.status = 'settled' and l.settled_date is not null
                        and l.settled_date >= v_s.tracking_start_month and l.settled_date < v_end then
                       case when l.direction = 'lent' then l.amount_paise else -l.amount_paise end
                   else 0
               end
           ), 0)::bigint,
           coalesce(sum(
               case
                   when l.entry_date >= v_start and l.entry_date < v_end then
                       case when l.direction = 'borrowed' then l.amount_paise else -l.amount_paise end
                   else 0
               end
               +
               case
                   when l.status = 'settled' and l.settled_date is not null
                        and l.settled_date >= v_start and l.settled_date < v_end then
                       case when l.direction = 'lent' then l.amount_paise else -l.amount_paise end
                   else 0
               end
           ), 0)::bigint
      into v_lend_all, v_lend_m
      from public.lendings l
     where l.customer_id = v_cust
       and l.deleted_at is null;

    v_closed  := v_end <= v_today;
    v_reserve := case when v_closed then v_s.emergency_target_paise
                      else greatest(v_s.emergency_target_paise - v_emg_m, 0) end;
    v_total   := v_s.opening_balance_paise + v_inc_all - v_spend_all + v_lend_all;
    v_usable  := v_total - v_reserve;
    v_funding := case when v_start = v_s.tracking_start_month then v_s.emergency_target_paise else 0 end;
    v_proj    := v_inc_m - v_spend_m - v_funding;
    v_floor_bal := case when v_s.floor_basis = 'usable' then v_usable else v_total end;
    v_status  := case when v_floor_bal < v_s.balance_floor_paise then 'breach'
                      when v_floor_bal < v_s.balance_floor_paise + v_s.warning_buffer_paise then 'warning'
                      else 'ok' end;
    v_month_opening := v_s.opening_balance_paise
        + (v_inc_all - v_inc_m)
        - (v_spend_all - (v_spend_m + v_emg_m))
        + (v_lend_all - v_lend_m);

    return query select
        v_start, v_s.tracking_start_month, v_closed,
        v_total, v_reserve, v_usable,
        v_inc_m, v_spend_m, v_emg_m,
        v_funding, v_proj,
        v_emg_m, v_proj - v_emg_m,
        v_s.balance_floor_paise, v_s.floor_basis::text, v_floor_bal,
        v_floor_bal - v_s.balance_floor_paise, v_status,
        v_month_opening;
end;
$$;

revoke all on function public.balance_summary(date, uuid, date) from public, anon;
grant execute on function public.balance_summary(date, uuid, date) to authenticated;

-- ============================================================================
-- 5. Privilege & RLS Verification Assertions (rolls back migration on failure)
-- ============================================================================
do $$
begin
    if not has_function_privilege('authenticated', 'public.balance_summary(date, uuid, date)', 'EXECUTE') then
        raise exception 'Expected authenticated role to have EXECUTE privilege on public.balance_summary(date, uuid, date)';
    end if;
    if has_function_privilege('anon', 'public.balance_summary(date, uuid, date)', 'EXECUTE') then
        raise exception 'Expected anon role NOT to have EXECUTE privilege on public.balance_summary(date, uuid, date)';
    end if;
    if has_function_privilege('public', 'public.balance_summary(date, uuid, date)', 'EXECUTE') then
        raise exception 'Expected public role NOT to have EXECUTE privilege on public.balance_summary(date, uuid, date)';
    end if;

    if not has_table_privilege('authenticated', 'public.lendings', 'SELECT, INSERT, UPDATE') then
        raise exception 'Expected authenticated role to have SELECT, INSERT, UPDATE on public.lendings';
    end if;
    if has_table_privilege('authenticated', 'public.lendings', 'DELETE')
       or has_table_privilege('authenticated', 'public.lendings', 'TRUNCATE') then
        raise exception 'Expected authenticated role NOT to have DELETE or TRUNCATE on public.lendings';
    end if;
    if has_table_privilege('anon', 'public.lendings', 'SELECT') then
        raise exception 'Expected anon role NOT to access public.lendings';
    end if;
    if not exists (
        select 1
          from pg_class cls
          join pg_namespace ns on ns.oid = cls.relnamespace
         where ns.nspname = 'public'
           and cls.relname = 'lendings'
           and cls.relrowsecurity = true
    ) then
        raise exception 'Expected RLS to be enabled on public.lendings';
    end if;
end;
$$;

commit;
