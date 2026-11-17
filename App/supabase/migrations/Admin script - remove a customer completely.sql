-- Cents: REMOVE a customer completely (their data and their access).
-- Run in the Supabase SQL editor, ONCE, after editing the email. It cannot be undone:
-- offer the customer a data export first. Afterwards, delete their login in the dashboard
-- (Authentication > Users). Private receipt files are purged automatically from storage.
do $$
declare
    v_email text := '<CUSTOMER_EMAIL_LOWERCASE>';
    v_id    uuid;
    v_role  text;
begin
    select a.user_id, a.role into v_id, v_role from public.allowed_users a where a.email = lower(v_email);
    if v_role is distinct from 'customer' then
        raise exception 'That email is not a customer on the allowlist.';
    end if;

    if v_id is not null then
        delete from storage.objects     where bucket_id = 'receipts' and (storage.foldername(name))[1] = v_id::text;
        delete from public.ca_notes     where customer_id = v_id;
        delete from public.attachments  where customer_id = v_id;
        delete from public.goals        where customer_id = v_id;
        delete from public.transactions where customer_id = v_id;
        delete from public.income       where customer_id = v_id;
        delete from public.categories   where customer_id = v_id;
        delete from public.settings     where customer_id = v_id;
        delete from public.export_log   where customer_id = v_id;
        delete from public.customers    where id = v_id;
        delete from public.change_log   where customer_id = v_id;
    end if;
    delete from public.allowed_users where email = lower(v_email);
    raise notice 'Customer % and all their receipt files removed. Now delete their login in the dashboard.', v_email;
end $$;
