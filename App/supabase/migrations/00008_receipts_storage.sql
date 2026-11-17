-- Phase 5B: 00008_receipts_storage.sql
-- 1. Metadata columns on public.attachments (file_size_bytes, mime_type).
-- 2. Private Supabase Storage bucket 'receipts' (10MB limit, allowed image/PDF types).
-- 3. Row Level Security policies on storage.objects:
--    - Customers can select, insert, update, delete only inside their own <customer_id>/ folder.
--    - Auditor can select only when public.ca_can_view(customer_id) is true.
--    - Auditor can never insert, update, or delete.
--    - Anonymous users get no access.
-- Run AFTER 00001 to 00007, once only.
-- Note: RLS is already enabled on storage.objects by Supabase, so it is not
-- altered here (the SQL editor is not allowed to alter that table).

-- ============================================================================
-- 1. Metadata columns on public.attachments
-- ============================================================================
alter table public.attachments
    add column if not exists file_size_bytes bigint,
    add column if not exists mime_type text;

-- ============================================================================
-- 2. Receipts private storage bucket
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'receipts',
    'receipts',
    false,
    10485760, -- 10MB (10 * 1024 * 1024 bytes)
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update set
    public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- ============================================================================
-- 3. Row Level Security policies on storage.objects for 'receipts' bucket
-- Folder level [1] in storage.objects is the customer UUID:
-- Path convention: <customer_id>/<entry_type>_<entry_id>_<timestamp>_<clean_filename>
-- ============================================================================

-- SELECT: Customers can view files in their own folder; Auditor can view only when shared
drop policy if exists receipts_select on storage.objects;
create policy receipts_select on storage.objects
    for select to authenticated
    using (
        bucket_id = 'receipts'
        and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and (
            public.own_customer(((storage.foldername(name))[1])::uuid)
            or public.ca_can_view(((storage.foldername(name))[1])::uuid)
        )
    );

-- INSERT: Customers can upload only into their own customer folder
drop policy if exists receipts_insert on storage.objects;
create policy receipts_insert on storage.objects
    for insert to authenticated
    with check (
        bucket_id = 'receipts'
        and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.own_customer(((storage.foldername(name))[1])::uuid)
    );

-- UPDATE: Customers can update/replace only inside their own customer folder
drop policy if exists receipts_update on storage.objects;
create policy receipts_update on storage.objects
    for update to authenticated
    using (
        bucket_id = 'receipts'
        and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.own_customer(((storage.foldername(name))[1])::uuid)
    )
    with check (
        bucket_id = 'receipts'
        and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.own_customer(((storage.foldername(name))[1])::uuid)
    );

-- DELETE: Customers can delete files only inside their own customer folder
drop policy if exists receipts_delete on storage.objects;
create policy receipts_delete on storage.objects
    for delete to authenticated
    using (
        bucket_id = 'receipts'
        and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and public.own_customer(((storage.foldername(name))[1])::uuid)
    );
