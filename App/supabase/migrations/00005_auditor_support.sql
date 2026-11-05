-- Phase 5A: 00005_auditor_support.sql
-- Support for the auditor (Khanak) view: a personal/business flag on income,
-- a period summary function for financial-year totals, and lookup indexes.
-- Run AFTER 00001 to 00004, once only.

-- ============================================================================
-- 1. Income gets the same tax flag as spending (personal / business / unsure)
-- ============================================================================
alter table public.income
    add column tax_flag text not null default 'unsure'
        check (tax_flag in ('personal', 'business', 'unsure'));

-- ============================================================================
-- 2. Lookup indexes (the ledger, notes and filters will use these)
-- ============================================================================
create index if not exists income_entry_date_idx       on public.income (entry_date)       where deleted_at is null;
create index if not exists transactions_entry_date_idx on public.transactions (entry_date) where deleted_at is null;
create index if not exists transactions_category_idx   on public.transactions (category_id);
create index if not exists ca_notes_transaction_idx    on public.ca_notes (transaction_id);
create index if not exists ca_notes_income_idx         on public.ca_notes (income_id);
create index if not exists ca_notes_parent_idx         on public.ca_notes (parent_note_id);
create index if not exists ca_notes_open_idx           on public.ca_notes (status) where deleted_at is null and parent_note_id is null;

-- ============================================================================
-- 3. period_totals(from, to): grouped totals for any date range (both dates inclusive)
--    * income rows: one per tax flag. gross = amount, net = amount - TDS (money actually received)
--    * spend rows: one per tax flag and category (the app joins category names/paths)
--    * deleted entries are excluded
--    SECURITY INVOKER: runs as the logged-in user, so RLS still applies
--    (password-only sessions and strangers get no rows).
-- ============================================================================
create or replace function public.period_totals(p_from date, p_to date)
returns table (
    entry_kind   text,
    tax_flag     text,
    category_id  uuid,
    entries      bigint,
    gross_paise  bigint,
    tds_paise    bigint,
    net_paise    bigint
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
    select 'income'::text,
           i.tax_flag,
           null::uuid,
           count(*)::bigint,
           coalesce(sum(i.amount_paise), 0)::bigint,
           coalesce(sum(i.tds_paise), 0)::bigint,
           coalesce(sum(i.amount_paise - i.tds_paise), 0)::bigint
      from public.income i
     where i.deleted_at is null
       and i.entry_date between p_from and p_to
     group by i.tax_flag
    union all
    select 'spend'::text,
           t.tax_flag,
           t.category_id,
           count(*)::bigint,
           coalesce(sum(t.amount_paise), 0)::bigint,
           0::bigint,
           coalesce(sum(t.amount_paise), 0)::bigint
      from public.transactions t
     where t.deleted_at is null
       and t.entry_date between p_from and p_to
     group by t.tax_flag, t.category_id;
$$;

revoke all on function public.period_totals(date, date) from public, anon;
grant execute on function public.period_totals(date, date) to authenticated;
