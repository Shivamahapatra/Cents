-- ============================================================================
-- Cents: WIPE & RESEED the Public Demo Account
-- ============================================================================
-- Run this in the Supabase SQL Editor before a demo (or to reset fake data).
-- Requirements:
--   * 00016_demo_account.sql has been applied.
--   * Exactly one customer in public.allowed_users has is_demo = true.
-- Targets ONLY the is_demo = true customer row; never touches any real customer,
-- the owner, or the auditor.
-- ============================================================================
do $$
declare
    v_id             uuid;
    v_email          text;
    v_today          date := (now() at time zone 'Asia/Kolkata')::date;
    v_cur_start      date;
    v_prev_start     date;
    v_cur_month      text;
    v_expenses_root  uuid;
    v_cat_rent       uuid;
    v_cat_groceries  uuid;
    v_cat_dining     uuid;
    v_cat_transport  uuid;
begin
    select a.user_id, a.email
      into v_id, v_email
      from public.allowed_users a
     where a.is_demo = true
       and a.role = 'customer'
       and not a.is_owner;

    if v_id is null then
        raise exception 'No active demo customer found (allowed_users.is_demo = true with login created).';
    end if;

    -- 1. Ensure customer row exists, sharing stays OFF, and onboarding gates are clear
    perform public.provision_customer(v_id, 'Demo User', false);
    update public.customers
       set display_name = 'Demo User',
           share_with_ca = false,
           privacy_ack_at = coalesce(privacy_ack_at, now()),
           must_change_password = false
     where id = v_id;

    -- 2. Wipe previous demo entries, receipts, goals, logs, and custom sub-buckets
    delete from storage.objects     where bucket_id = 'receipts' and (storage.foldername(name))[1] = v_id::text;
    delete from public.ca_notes     where customer_id = v_id;
    delete from public.attachments  where customer_id = v_id;
    delete from public.goals        where customer_id = v_id;
    delete from public.transactions where customer_id = v_id;
    delete from public.income       where customer_id = v_id;

    update public.categories
       set deleted_at = null, deleted_by = null
     where customer_id = v_id
       and parent_id is null
       and kind in ('emergency_fund', 'savings', 'expenses');

    delete from public.categories
     where customer_id = v_id
       and (parent_id is not null or kind not in ('emergency_fund', 'savings', 'expenses'));

    -- 3. Configure realistic sample settings relative to current IST month
    v_cur_start  := date_trunc('month', v_today)::date;
    v_prev_start := (v_cur_start - interval '1 month')::date;
    v_cur_month  := to_char(v_cur_start, 'YYYY-MM');

    update public.settings
       set opening_balance_paise  = 4500000, -- ₹45,000
           balance_floor_paise    = 1500000, -- ₹15,000
           warning_buffer_paise   = 500000,  -- ₹5,000
           emergency_target_paise = 500000,  -- ₹5,000
           floor_basis            = 'usable',
           tracking_start_month   = v_prev_start,
           updated_by             = v_id
     where customer_id = v_id;

    -- 4. Create sample sub-buckets under Expenses
    select c.id into v_expenses_root
      from public.categories c
     where c.customer_id = v_id
       and c.parent_id is null
       and c.kind = 'expenses'
       and c.deleted_at is null
     limit 1;

    insert into public.categories (customer_id, parent_id, name, kind, sort_order, created_by)
    values (v_id, v_expenses_root, 'Rent & Utilities', 'expenses', 1, v_id)
    returning id into v_cat_rent;

    insert into public.categories (customer_id, parent_id, name, kind, sort_order, created_by)
    values (v_id, v_expenses_root, 'Groceries', 'expenses', 2, v_id)
    returning id into v_cat_groceries;

    insert into public.categories (customer_id, parent_id, name, kind, sort_order, created_by)
    values (v_id, v_expenses_root, 'Dining Out', 'expenses', 3, v_id)
    returning id into v_cat_dining;

    insert into public.categories (customer_id, parent_id, name, kind, sort_order, created_by)
    values (v_id, v_expenses_root, 'Transport', 'expenses', 4, v_id)
    returning id into v_cat_transport;

    -- 5. Seed previous month FAKE entries (so closing balance carries over cleanly)
    insert into public.income (customer_id, entry_date, amount_paise, tds_paise, source, client, invoice_number, tax_flag, note, created_by)
    values
        (v_id, v_prev_start + 4,  8500000, 850000, 'Retainer Fee (Sample)',  'Northstar Studio', 'DEMO-101', 'business', 'Fake demo invoice', v_id),
        (v_id, v_prev_start + 18, 2500000,      0, 'Workshop Payout (Sample)', 'Design Guild',   'DEMO-102', 'business', 'Fake workshop income', v_id);

    insert into public.transactions (customer_id, entry_date, amount_paise, category_id, payment_method, tax_flag, from_emergency, note, created_by)
    values
        (v_id, v_prev_start + 1,  2200000, v_cat_rent,      'Bank Transfer', 'personal', false, 'Sample apartment rent', v_id),
        (v_id, v_prev_start + 7,   420000, v_cat_groceries, 'UPI',           'personal', false, 'Sample weekly groceries', v_id),
        (v_id, v_prev_start + 14,  185000, v_cat_dining,    'Card',          'personal', false, 'Sample dinner with friends', v_id),
        (v_id, v_prev_start + 21,  310000, v_cat_transport, 'UPI',           'business', false, 'Sample client travel', v_id),
        (v_id, v_prev_start + 24,  150000, v_cat_transport, 'UPI',           'personal', true,  'Sample urgent cab repair (emergency)', v_id);

    -- 6. Seed current month FAKE entries (clamped to <= v_today so no future entries)
    insert into public.income (customer_id, entry_date, amount_paise, tds_paise, source, client, invoice_number, tax_flag, note, created_by)
    values
        (v_id, v_cur_start, 6500000, 650000, 'Monthly Retainer (Sample)', 'Northstar Studio', 'DEMO-201', 'business', 'Fake current month retainer', v_id);

    insert into public.transactions (customer_id, entry_date, amount_paise, category_id, payment_method, tax_flag, from_emergency, note, created_by)
    values
        (v_id, v_cur_start,                                    2200000, v_cat_rent,      'Bank Transfer', 'personal', false, 'Sample current month rent', v_id),
        (v_id, least(v_today, (v_cur_start + 2)::date),         280000, v_cat_groceries, 'UPI',           'personal', false, 'Sample fresh produce & staples', v_id),
        (v_id, least(v_today, (v_cur_start + 5)::date),         125000, v_cat_dining,    'Card',          'personal', false, 'Sample coffee & lunch', v_id),
        (v_id, v_today,                                         160000, v_cat_transport, 'UPI',           'business', false, 'Sample commute & metro pass', v_id);

    -- 7. Seed sample bucket goals for current month
    insert into public.goals (customer_id, category_id, month, limit_paise, goal_type, created_by)
    values
        (v_id, v_cat_groceries, v_cur_month, 800000, 'limit', v_id), -- ₹8,000 limit
        (v_id, v_cat_dining,    v_cur_month, 400000, 'limit', v_id); -- ₹4,000 limit

    -- 8. Clear audit/export logs so each demo starts tidy
    delete from public.export_log where customer_id = v_id;
    delete from public.change_log where customer_id = v_id;

    raise notice 'Demo account (%) wiped and reseeded with sample fake data.', v_email;
end $$;
