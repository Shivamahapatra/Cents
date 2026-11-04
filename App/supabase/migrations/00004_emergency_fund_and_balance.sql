-- Phase 3 prep: 00004_emergency_fund_and_balance.sql
-- Cents money model:
--   * Total balance  = opening balance + income received - ALL spending (including emergency-fund spending)
--   * Emergency fund = a reserve (default ₹500) inside the total balance. Using it is a normal spend
--                      flagged "from_emergency". At month end it is topped back up from the main balance.
--   * Usable balance = total balance - emergency reserve
--   * Savings        = CALCULATED (income - spending), never logged as an outflow
-- Run AFTER 00001, 00002 and 00003, once only.

-- ============================================================================
-- 1. New columns
-- ============================================================================
alter table public.transactions
    add column from_emergency boolean not null default false;

alter table public.settings
    add column emergency_target_paise bigint not null default 50000 check (emergency_target_paise >= 0),
    add column floor_basis text not null default 'total' check (floor_basis in ('total', 'usable')),
    add column tracking_start_month date
        check (tracking_start_month is null or extract(day from tracking_start_month) = 1);

-- ============================================================================
-- 2. Rules enforced by the database itself
--    a) Savings / Emergency Fund are calculated, so nothing can be logged against them.
--       (Only checked on new rows or when the category changes, so old rows can still be edited or deleted.)
--    b) Emergency-fund spending in a month can never exceed the emergency target.
-- ============================================================================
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
        select c.kind into v_kind from public.categories c where c.id = new.category_id;
        if v_kind in ('savings', 'emergency_fund') then
            raise exception 'Savings and Emergency Fund are calculated for you, not logged. Choose a spending category.';
        end if;
    end if;

    if new.from_emergency and new.deleted_at is null then
        -- lock the single settings row so two emergency entries cannot slip in together
        select s.emergency_target_paise into v_target from public.settings s where s.id = 1 for update;

        select coalesce(sum(t.amount_paise), 0) into v_used
        from public.transactions t
        where t.from_emergency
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

drop trigger if exists trg_guard_transaction_rules on public.transactions;
create trigger trg_guard_transaction_rules
    before insert or update on public.transactions
    for each row execute function public.guard_transaction_rules();

-- ============================================================================
-- 3. One source of truth for every dashboard number
--    SECURITY INVOKER: it runs as the logged-in user, so RLS still applies
--    (password-only sessions and strangers get no rows).
--    Returns NO rows until tracking_start_month is set in settings.
--    p_today exists only so the month-end behaviour can be tested; the app never passes it.
--    Income counts as money actually received: amount - TDS withheld.
-- ============================================================================
create or replace function public.balance_summary(p_month date, p_today date default null)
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
    if p_month is null then
        return;
    end if;

    v_start := p_month - (extract(day from p_month)::int - 1);
    v_end   := (v_start + interval '1 month')::date;
    v_today := coalesce(p_today, (now() at time zone 'Asia/Kolkata')::date);

    select * into v_s from public.settings st where st.id = 1;
    if not found or v_s.tracking_start_month is null or v_start < v_s.tracking_start_month then
        return;
    end if;

    select coalesce(sum(i.amount_paise - i.tds_paise), 0) into v_inc_all
      from public.income i
     where i.deleted_at is null and i.entry_date >= v_s.tracking_start_month and i.entry_date < v_end;

    select coalesce(sum(t.amount_paise), 0) into v_spend_all
      from public.transactions t
     where t.deleted_at is null and t.entry_date >= v_s.tracking_start_month and t.entry_date < v_end;

    select coalesce(sum(i.amount_paise - i.tds_paise), 0) into v_inc_m
      from public.income i
     where i.deleted_at is null and i.entry_date >= v_start and i.entry_date < v_end;

    select coalesce(sum(t.amount_paise) filter (where not t.from_emergency), 0),
           coalesce(sum(t.amount_paise) filter (where t.from_emergency), 0)
      into v_spend_m, v_emg_m
      from public.transactions t
     where t.deleted_at is null and t.entry_date >= v_start and t.entry_date < v_end;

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

revoke all on function public.balance_summary(date, date) from public, anon;
grant execute on function public.balance_summary(date, date) to authenticated;
