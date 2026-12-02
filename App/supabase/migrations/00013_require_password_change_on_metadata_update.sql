-- Migration 00013_require_password_change_on_metadata_update.sql
-- Handles GoTrue inserting auth.users before writing raw_app_meta_data:
-- When raw_app_meta_data->>'require_password_change' becomes 'true' on UPDATE,
-- sets public.customers.must_change_password = true idempotently.
-- Run AFTER 00012_owner_friend_management.sql, once only.

create or replace function public.sync_require_password_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if coalesce(new.raw_app_meta_data ->> 'require_password_change', '') = 'true'
       and coalesce(old.raw_app_meta_data ->> 'require_password_change', '') is distinct from 'true' then
        update public.customers
           set must_change_password = true
         where id = new.id
           and must_change_password is distinct from true;
    end if;

    return new;
end;
$$;

drop trigger if exists on_auth_user_app_metadata_password_change on auth.users;
create trigger on_auth_user_app_metadata_password_change
    after update of raw_app_meta_data on auth.users
    for each row execute function public.sync_require_password_change();
