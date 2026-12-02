-- ============================================================================
-- Migration 00015: Net Income After TDS in Spending Calendar (month_daily_spend)
-- ============================================================================
-- Updates public.month_daily_spend(p_month, p_customer_id) so daily income_paise
-- sums net cash received (amount_paise - tds_paise), matching balance_summary.
-- Keeps exact function signature, output columns, SECURITY INVOKER, RLS/role checks,
-- REVOKE, and GRANT intact.
-- ============================================================================

create or replace function public.month_daily_spend(
    p_month       date,
    p_customer_id uuid default null
)
returns table (
    day_date              date,
    regular_spend_paise   bigint,
    emergency_spend_paise bigint,
    income_paise          bigint,
    spend_count           int,
    income_count          int
)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
    v_role  text;
    v_cust  uuid;
    v_start date;
    v_end   date;
begin
    v_role := public.app_role();
    if v_role is null or p_month is null then
        return;
    end if;

    v_cust := coalesce(p_customer_id, auth.uid());
    if v_role = 'customer' and v_cust is distinct from auth.uid() then
        raise exception 'Access denied: customers can only view their own daily spending.';
    end if;

    v_start := p_month - (extract(day from p_month)::int - 1);
    v_end   := (v_start + interval '1 month')::date;

    return query
    with daily_spend as (
        select t.entry_date as day_date,
               coalesce(sum(t.amount_paise) filter (where not t.from_emergency), 0)::bigint as regular_spend_paise,
               coalesce(sum(t.amount_paise) filter (where t.from_emergency), 0)::bigint     as emergency_spend_paise,
               count(*)::int as spend_count
          from public.transactions t
         where t.customer_id = v_cust
           and t.deleted_at is null
           and t.entry_date >= v_start
           and t.entry_date < v_end
         group by t.entry_date
    ),
    daily_income as (
        select i.entry_date as day_date,
               coalesce(sum(i.amount_paise - i.tds_paise), 0)::bigint as income_paise,
               count(*)::int as income_count
          from public.income i
         where i.customer_id = v_cust
           and i.deleted_at is null
           and i.entry_date >= v_start
           and i.entry_date < v_end
         group by i.entry_date
    )
    select d.day_date::date,
           coalesce(s.regular_spend_paise, 0)::bigint   as regular_spend_paise,
           coalesce(s.emergency_spend_paise, 0)::bigint as emergency_spend_paise,
           coalesce(inc.income_paise, 0)::bigint        as income_paise,
           coalesce(s.spend_count, 0)::int              as spend_count,
           coalesce(inc.income_count, 0)::int           as income_count
      from generate_series(v_start, (v_end - interval '1 day')::date, interval '1 day') as d(day_date)
      left join daily_spend s on s.day_date = d.day_date::date
      left join daily_income inc on inc.day_date = d.day_date::date
     order by d.day_date asc;
end;
$$;

revoke all on function public.month_daily_spend(date, uuid) from public, anon;
grant execute on function public.month_daily_spend(date, uuid) to authenticated;

do $$
begin
    if not has_function_privilege('authenticated', 'public.month_daily_spend(date, uuid)', 'EXECUTE') then
        raise exception 'Expected authenticated role to have EXECUTE privilege on public.month_daily_spend(date, uuid)';
    end if;
    if has_function_privilege('anon', 'public.month_daily_spend(date, uuid)', 'EXECUTE') then
        raise exception 'Expected anon role NOT to have EXECUTE privilege on public.month_daily_spend(date, uuid)';
    end if;
    if has_function_privilege('public', 'public.month_daily_spend(date, uuid)', 'EXECUTE') then
        raise exception 'Expected public role NOT to have EXECUTE privilege on public.month_daily_spend(date, uuid)';
    end if;
end;
$$;
