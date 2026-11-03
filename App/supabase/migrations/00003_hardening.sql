-- Phase 1A: 00003_hardening.sql
-- Cents: closes gaps found while testing 00001 + 00002 on a real Postgres.
-- Run AFTER 00001 and 00002, once only.
--   1. The owner could hide (soft-delete) or re-date the auditor's notes.
--   2. created_at / created_by / note targets could be rewritten on any row.
--   3. Logged-in roles still held DELETE / TRUNCATE privileges (RLS does not cover TRUNCATE).
--   4. A few missing sanity checks.

-- ============================================================================
-- 1. ca_notes: stricter guard (replaces the version in 00001)
-- The auditor's words and history are tamper-evident:
--   * nobody can change who wrote a note, what it is attached to, or when it was created
--   * the owner can change ONLY the status of a note written by someone else
--     (no editing the text, no hiding/soft-deleting it)
-- ============================================================================
create or replace function public.guard_ca_notes_text()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if public.app_role() is not null then
        if new.author_id is distinct from old.author_id
           or new.transaction_id is distinct from old.transaction_id
           or new.income_id is distinct from old.income_id
           or new.parent_note_id is distinct from old.parent_note_id
           or new.created_at is distinct from old.created_at then
            raise exception 'A note''s author, target and creation time can never be changed.';
        end if;

        if public.app_role() = 'admin' and old.author_id is distinct from auth.uid() then
            if new.body is distinct from old.body
               or new.deleted_at is distinct from old.deleted_at
               or new.deleted_by is distinct from old.deleted_by then
                raise exception 'The owner cannot edit or hide the auditor''s notes (status changes only).';
            end if;
        end if;
    end if;
    return new;
end;
$$;

-- ============================================================================
-- 2. created_at / created_by are write-once on every ledger table
-- ============================================================================
create or replace function public.guard_created_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if public.app_role() is not null then
        if new.created_at is distinct from old.created_at
           or (to_jsonb(new) ->> 'created_by') is distinct from (to_jsonb(old) ->> 'created_by') then
            raise exception 'created_at and created_by cannot be changed.';
        end if;
    end if;
    return new;
end;
$$;

drop trigger if exists trg_guard_created_categories on public.categories;
create trigger trg_guard_created_categories before update on public.categories for each row execute function public.guard_created_fields();
drop trigger if exists trg_guard_created_income on public.income;
create trigger trg_guard_created_income before update on public.income for each row execute function public.guard_created_fields();
drop trigger if exists trg_guard_created_transactions on public.transactions;
create trigger trg_guard_created_transactions before update on public.transactions for each row execute function public.guard_created_fields();
drop trigger if exists trg_guard_created_goals on public.goals;
create trigger trg_guard_created_goals before update on public.goals for each row execute function public.guard_created_fields();
drop trigger if exists trg_guard_created_attachments on public.attachments;
create trigger trg_guard_created_attachments before update on public.attachments for each row execute function public.guard_created_fields();

-- ============================================================================
-- 3. Privileges: belt and braces on top of RLS
-- RLS does not apply to TRUNCATE, and Supabase grants broad table privileges by default.
-- Nobody using the app/API should ever hard-delete, truncate, or touch protected tables directly.
-- ============================================================================
revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;
revoke insert, update on public.change_log from authenticated;
revoke insert, update on public.allowed_users from authenticated;

-- Same rules for tables created in later phases
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke delete, truncate on tables from authenticated;

-- ============================================================================
-- 4. Sanity checks
-- ============================================================================
alter table public.income
    add constraint income_tds_not_more_than_amount check (tds_paise <= amount_paise);

alter table public.settings
    add constraint settings_floor_and_buffer_not_negative check (balance_floor_paise >= 0 and warning_buffer_paise >= 0);
