-- Phase 6: 00007_export_log_and_privacy.sql
-- 1. A record that each customer has read the privacy notice.
-- 2. An export log: every workbook export is recorded, and customers can see when their
--    data was exported (by themselves or by the CA).
-- Run AFTER 00001 to 00006, once only.

-- ============================================================================
-- 1. Privacy acknowledgement (set by the customer, logged by the existing audit trigger)
-- ============================================================================
alter table public.customers add column privacy_ack_at timestamptz;
grant update (privacy_ack_at) on public.customers to authenticated;

-- ============================================================================
-- 2. Export log (append-only; written only through log_export())
-- ============================================================================
create table public.export_log (
    id             uuid primary key default gen_random_uuid(),
    customer_id    uuid not null references public.customers (id),
    exported_by    uuid not null references auth.users (id),
    exporter_role  text not null check (exporter_role in ('customer', 'auditor')),
    kind           text not null check (kind in ('workbook', 'full_data')),
    period_from    date,
    period_to      date,
    row_counts     jsonb not null default '{}'::jsonb,
    created_at     timestamptz not null default now()
);
create index export_log_customer_idx on public.export_log (customer_id, created_at desc);

alter table public.export_log enable row level security;

-- a customer sees every export of their own data; the auditor sees only her own exports
create policy export_log_select on public.export_log
    for select to authenticated
    using (
        public.own_customer(customer_id)
        or (public.app_role() = 'auditor' and exported_by = auth.uid() and public.ca_can_view(customer_id))
    );

revoke all on public.export_log from anon;
revoke insert, update, delete, truncate on public.export_log from authenticated;

create or replace function public.log_export(
    p_customer uuid,
    p_kind     text,
    p_from     date,
    p_to       date,
    p_counts   jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_role text := public.app_role();
begin
    if v_role = 'customer' then
        if p_customer is distinct from auth.uid() then
            raise exception 'Access denied: customers can only export their own data.';
        end if;
    elsif v_role = 'auditor' then
        if p_kind <> 'workbook' then
            raise exception 'Access denied: the auditor can only export workbooks.';
        end if;
        if not public.ca_can_view(p_customer) then
            raise exception 'Access denied: this customer has not shared their ledger.';
        end if;
    else
        raise exception 'Access denied.';
    end if;

    insert into public.export_log (customer_id, exported_by, exporter_role, kind, period_from, period_to, row_counts)
    values (p_customer, auth.uid(), v_role, p_kind, p_from, p_to, coalesce(p_counts, '{}'::jsonb));
end;
$$;

revoke all on function public.log_export(uuid, text, date, date, jsonb) from public, anon;
grant execute on function public.log_export(uuid, text, date, date, jsonb) to authenticated;
