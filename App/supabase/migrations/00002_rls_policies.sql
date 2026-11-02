-- Phase 1A: 00002_rls_policies.sql
-- Cents: Row Level Security (RLS) policies for admin and auditor
-- Enforces:
-- 1. Admin (Sneha): full select/insert/update on ledger tables.
-- 2. Auditor (Khanak): select-only across ledger, insert/update strictly on ca_notes.
-- 3. NO DELETE policies exist on any table (strict soft-delete via deleted_at).
-- 4. change_log: read-only for admin and auditor; direct insert/update/delete strictly blocked.
-- 5. Non-allowlist users: zero access to anything.

-- Enable RLS across all tables
alter table public.allowed_users enable row level security;
alter table public.categories enable row level security;
alter table public.income enable row level security;
alter table public.transactions enable row level security;
alter table public.goals enable row level security;
alter table public.settings enable row level security;
alter table public.ca_notes enable row level security;
alter table public.attachments enable row level security;
alter table public.change_log enable row level security;

-- ============================================================================
-- 1. allowed_users policies
-- ============================================================================
create policy "allowed_users_select"
    on public.allowed_users
    for select
    to authenticated
    using (public.app_role() in ('admin', 'auditor'));

create policy "allowed_users_admin_insert"
    on public.allowed_users
    for insert
    to authenticated
    with check (public.app_role() = 'admin');

create policy "allowed_users_admin_update"
    on public.allowed_users
    for update
    to authenticated
    using (public.app_role() = 'admin')
    with check (public.app_role() = 'admin');

-- ============================================================================
-- 2. categories policies
-- Admin can select/insert/update. Auditor can select only. No deletes.
-- ============================================================================
create policy "categories_select"
    on public.categories
    for select
    to authenticated
    using (public.app_role() in ('admin', 'auditor'));

create policy "categories_admin_insert"
    on public.categories
    for insert
    to authenticated
    with check (public.app_role() = 'admin');

create policy "categories_admin_update"
    on public.categories
    for update
    to authenticated
    using (public.app_role() = 'admin')
    with check (public.app_role() = 'admin');

-- ============================================================================
-- 3. income policies
-- Admin can select/insert/update. Auditor can select only. No deletes.
-- ============================================================================
create policy "income_select"
    on public.income
    for select
    to authenticated
    using (public.app_role() in ('admin', 'auditor'));

create policy "income_admin_insert"
    on public.income
    for insert
    to authenticated
    with check (public.app_role() = 'admin');

create policy "income_admin_update"
    on public.income
    for update
    to authenticated
    using (public.app_role() = 'admin')
    with check (public.app_role() = 'admin');

-- ============================================================================
-- 4. transactions policies
-- Admin can select/insert/update. Auditor can select only. No deletes.
-- ============================================================================
create policy "transactions_select"
    on public.transactions
    for select
    to authenticated
    using (public.app_role() in ('admin', 'auditor'));

create policy "transactions_admin_insert"
    on public.transactions
    for insert
    to authenticated
    with check (public.app_role() = 'admin');

create policy "transactions_admin_update"
    on public.transactions
    for update
    to authenticated
    using (public.app_role() = 'admin')
    with check (public.app_role() = 'admin');

-- ============================================================================
-- 5. goals policies
-- Admin can select/insert/update. Auditor can select only. No deletes.
-- ============================================================================
create policy "goals_select"
    on public.goals
    for select
    to authenticated
    using (public.app_role() in ('admin', 'auditor'));

create policy "goals_admin_insert"
    on public.goals
    for insert
    to authenticated
    with check (public.app_role() = 'admin');

create policy "goals_admin_update"
    on public.goals
    for update
    to authenticated
    using (public.app_role() = 'admin')
    with check (public.app_role() = 'admin');

-- ============================================================================
-- 6. settings policies
-- Single row settings: Admin and auditor can read. Only admin can update.
-- ============================================================================
create policy "settings_select"
    on public.settings
    for select
    to authenticated
    using (public.app_role() in ('admin', 'auditor'));

create policy "settings_admin_update"
    on public.settings
    for update
    to authenticated
    using (public.app_role() = 'admin')
    with check (public.app_role() = 'admin');

-- ============================================================================
-- 7. ca_notes policies
-- Both can read notes.
-- Auditor can INSERT notes where author_id = auth.uid()
-- Admin can INSERT replies/notes where author_id = auth.uid()
-- Auditor can UPDATE her own notes where author_id = auth.uid()
-- Admin can UPDATE notes (e.g. resolve status)
-- No DELETE for anyone.
-- ============================================================================
create policy "ca_notes_select"
    on public.ca_notes
    for select
    to authenticated
    using (public.app_role() in ('admin', 'auditor'));

create policy "ca_notes_insert"
    on public.ca_notes
    for insert
    to authenticated
    with check (
        public.app_role() in ('admin', 'auditor') and
        author_id = auth.uid()
    );

create policy "ca_notes_auditor_update_own"
    on public.ca_notes
    for update
    to authenticated
    using (
        public.app_role() = 'auditor' and
        author_id = auth.uid()
    )
    with check (
        public.app_role() = 'auditor' and
        author_id = auth.uid()
    );

create policy "ca_notes_admin_update"
    on public.ca_notes
    for update
    to authenticated
    using (public.app_role() = 'admin')
    with check (public.app_role() = 'admin');

-- ============================================================================
-- 8. attachments policies
-- Metadata: Admin can select/insert/update. Auditor can select only.
-- ============================================================================
create policy "attachments_select"
    on public.attachments
    for select
    to authenticated
    using (public.app_role() in ('admin', 'auditor'));

create policy "attachments_admin_insert"
    on public.attachments
    for insert
    to authenticated
    with check (public.app_role() = 'admin');

create policy "attachments_admin_update"
    on public.attachments
    for update
    to authenticated
    using (public.app_role() = 'admin')
    with check (public.app_role() = 'admin');

-- ============================================================================
-- 9. change_log policies
-- Read-only for admin and auditor. Written exclusively via security definer trigger.
-- Zero INSERT/UPDATE/DELETE policies exist.
-- ============================================================================
create policy "change_log_select"
    on public.change_log
    for select
    to authenticated
    using (public.app_role() in ('admin', 'auditor'));
