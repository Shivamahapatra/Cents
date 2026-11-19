-- Phase 4: 00009_goals_and_alerts.sql
-- Refines public.goals for the Phase 4 Goal Engine & Red Alerts, and adds the
-- monthly per-category spend aggregation function for the dashboard:
--   1. Drops goals_goal_type_check and replaces it with ('limit', 'target'), default 'limit'.
--   2. Enforces at most one active goal row per (customer_id, category_id, month).
--   3. Enforces database-level rules via guard_goal_rules():
--      a) Cannot set goals on auto-calculated buckets ('savings', 'emergency_fund').
--      b) category_id and month are write-once on existing goal rows.
--      c) Goals apply from next month onwards (in Asia/Kolkata time); past and current
--         month goal rows (month <= current IST month) cannot be inserted, edited, or deleted.
--   4. Adds month_category_spend(p_month, p_customer_id) SECURITY INVOKER SQL aggregate
--      returning regular_spend_paise and emergency_spend_paise grouped by category_id.
-- Run AFTER 00001 to 00008, once only.

-- ============================================================================
-- 1. Update goal_type constraint from ('max', 'min') to ('limit', 'target')
-- ============================================================================
alter table public.goals drop constraint goals_goal_type_check;

update public.goals set goal_type = 'limit'  where goal_type = 'max';
update public.goals set goal_type = 'target' where goal_type = 'min';

alter table public.goals
    alter column goal_type set default 'limit',
    add constraint goals_goal_type_check check (goal_type in ('limit', 'target'));

-- ============================================================================
-- 2. Indexes: one active goal per (customer_id, category_id, month)
-- ============================================================================
create unique index if not exists goals_unique_active_per_month
    on public.goals (customer_id, category_id, month)
    where deleted_at is null;

create index if not exists goals_customer_month_idx
    on public.goals (customer_id, category_id, month desc)
    where deleted_at is null;

-- ============================================================================
-- 3. Database guard trigger for goal rules & history immutability
-- ============================================================================
create or replace function public.guard_goal_rules()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_kind          text;
    v_current_month text;
begin
    if public.app_role() is not null then
        v_current_month := to_char((now() at time zone 'Asia/Kolkata')::date, 'YYYY-MM');

        if tg_op = 'UPDATE' then
            if new.category_id is distinct from old.category_id
               or new.month is distinct from old.month then
                raise exception 'A goal''s bucket and effective month cannot be changed.';
            end if;

            if old.month <= v_current_month then
                raise exception 'Past and current month goals are locked and cannot be modified.';
            end if;
        end if;

        if new.month <= v_current_month then
            raise exception 'Goals apply from next month onwards (% or later). Past and current months cannot be rewritten.',
                to_char(((date_trunc('month', (now() at time zone 'Asia/Kolkata')::date) + interval '1 month')::date), 'YYYY-MM');
        end if;
    end if;

    if tg_op = 'INSERT' or new.category_id is distinct from old.category_id then
        select c.kind into v_kind
          from public.categories c
         where c.id = new.category_id
           and c.customer_id = new.customer_id;

        if v_kind in ('savings', 'emergency_fund') then
            raise exception 'Savings and Emergency Fund are calculated for you, not logged. Choose a spending or investment bucket.';
        end if;
    end if;

    return new;
end;
$$;

drop trigger if exists trg_guard_goal_rules on public.goals;
create trigger trg_guard_goal_rules
    before insert or update on public.goals
    for each row execute function public.guard_goal_rules();

-- ============================================================================
-- 4. Monthly per-category spending aggregate for dashboard goal progress
--    SECURITY INVOKER: runs as the logged-in user so RLS (own_customer or
--    ca_can_view) applies automatically. Separates regular spending from
--    emergency-fund spending per category for the given month.
-- ============================================================================
create or replace function public.month_category_spend(
    p_month       date,
    p_customer_id uuid default null
)
returns table (
    category_id           uuid,
    regular_spend_paise   bigint,
    emergency_spend_paise bigint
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
        raise exception 'Access denied: customers can only view their own category spending.';
    end if;

    v_start := p_month - (extract(day from p_month)::int - 1);
    v_end   := (v_start + interval '1 month')::date;

    return query
    select t.category_id,
           coalesce(sum(t.amount_paise) filter (where not t.from_emergency), 0)::bigint as regular_spend_paise,
           coalesce(sum(t.amount_paise) filter (where t.from_emergency), 0)::bigint     as emergency_spend_paise
      from public.transactions t
     where t.customer_id = v_cust
       and t.deleted_at is null
       and t.entry_date >= v_start
       and t.entry_date < v_end
     group by t.category_id;
end;
$$;

revoke all on function public.month_category_spend(date, uuid) from public, anon;
grant execute on function public.month_category_spend(date, uuid) to authenticated;
