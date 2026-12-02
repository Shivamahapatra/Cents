-- ============================================================================
-- Migration 00014: Month-over-Month Opening Balance Carry-Over
-- ============================================================================
-- Adds `month_opening_paise` to public.balance_summary(p_month, p_customer_id, p_today)
-- computed dynamically from prior-month entries ([tracking_start_month, v_start)):
--   month_opening_paise = settings.opening_balance_paise + prior_income - prior_spend
--
-- Properties:
--   * In tracking_start_month: equals settings.opening_balance_paise.
--   * In month N + 1: equals closing total_paise of month N (including negative).
--   * Closing balance of month N = month_opening_paise + month_income_paise
--     - (month_spend_paise + month_emergency_paise), identical to total_paise.
--   * Works identically for past months and avoids mutable stored snapshots.
--   * Keeps SECURITY INVOKER, exact RLS/role checks, REVOKE, and GRANT intact.
-- ============================================================================

drop function if exists public.balance_summary(date, uuid, date);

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
    v_month_opening := v_s.opening_balance_paise
        + (v_inc_all - v_inc_m)
        - (v_spend_all - (v_spend_m + v_emg_m));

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
end;
$$;
