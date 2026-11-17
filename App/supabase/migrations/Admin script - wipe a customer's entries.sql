-- Cents: WIPE a customer's entries but keep their account.
-- Use it to clear test entries (or at go-live). Run in the Supabase SQL editor, ONCE, after editing the email.
-- It deletes: income, spending, notes, goals, attachment records and receipt files, added buckets, the change log and
-- the export log for that customer, and resets their settings. It cannot be undone.
do $$
declare
    v_email text := '<CUSTOMER_EMAIL_LOWERCASE>';
    v_id    uuid;
    v_role  text;
begin
    select a.user_id, a.role into v_id, v_role from public.allowed_users a where a.email = lower(v_email);
    if v_id is null or v_role is distinct from 'customer' then
        raise exception 'No customer with that email (or their login has not been created yet).';
    end if;

    delete from storage.objects     where bucket_id = 'receipts' and (storage.foldername(name))[1] = v_id::text;
    delete from public.ca_notes     where customer_id = v_id;
    delete from public.attachments  where customer_id = v_id;
    delete from public.goals        where customer_id = v_id;
    delete from public.transactions where customer_id = v_id;
    delete from public.income       where customer_id = v_id;

    update public.categories set deleted_at = null, deleted_by = null
     where customer_id = v_id and parent_id is null and kind in ('emergency_fund', 'savings', 'expenses');
    delete from public.categories
     where customer_id = v_id and (parent_id is not null or kind not in ('emergency_fund', 'savings', 'expenses'));

    update public.settings
       set opening_balance_paise = 0, tracking_start_month = null, floor_basis = 'total',
           emergency_target_paise = 50000, balance_floor_paise = 1500000, warning_buffer_paise = 500000
     where customer_id = v_id;

    delete from public.export_log where customer_id = v_id;
    delete from public.change_log where customer_id = v_id;   -- last, so it also forgets the steps above
    raise notice 'Entries wiped for %', v_email;
end $$;
