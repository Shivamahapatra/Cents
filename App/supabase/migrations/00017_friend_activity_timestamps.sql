-- 00017: Owner-only customer activity timestamps for /friends directory
-- Depends on 00016_demo_account.sql (allowed_users.is_demo) and 00012_owner_friend_management.sql.
-- Adds is_demo, last_ledger_update_at (dates only; zero amounts/categories/notes),
-- and last_sign_in_at to public.owner_list_allowed_users().

begin;

drop function if exists public.owner_list_allowed_users();

create or replace function public.owner_list_allowed_users()
returns table (
    id                    uuid,
    user_id               uuid,
    email                 text,
    display_name          text,
    role                  text,
    is_owner              boolean,
    is_demo               boolean,
    account_exists        boolean,
    mfa_enrolled          boolean,
    created_at            timestamptz,
    last_ledger_update_at timestamptz,
    last_sign_in_at       timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
begin
    if not public.is_owner() then
        raise exception 'Access denied.';
    end if;

    return query
    select a.id,
           coalesce(a.user_id, u.id) as user_id,
           a.email,
           coalesce(c.display_name, a.display_name) as display_name,
           a.role,
           a.is_owner,
           coalesce(a.is_demo, false) as is_demo,
           (u.id is not null) as account_exists,
           coalesce(
               exists (
                   select 1
                     from auth.mfa_factors f
                    where f.user_id = u.id
                      and f.status::text = 'verified'
               ),
               false
           ) as mfa_enrolled,
           a.created_at,
           case
               when u.id is null then null
               else greatest(
                   (select max(greatest(t.created_at, t.updated_at, t.deleted_at))
                      from public.transactions t
                     where t.customer_id = u.id),
                   (select max(greatest(i.created_at, i.updated_at, i.deleted_at))
                      from public.income i
                     where i.customer_id = u.id)
               )
           end as last_ledger_update_at,
           u.last_sign_in_at
      from public.allowed_users a
      left join auth.users u
             on u.deleted_at is null
            and (u.id = a.user_id or (a.user_id is null and lower(u.email) = a.email))
      left join public.customers c
             on c.id = u.id
     order by a.is_owner desc, a.role asc, a.created_at asc;
end;
$$;

revoke all on function public.owner_list_allowed_users() from public, anon;
grant execute on function public.owner_list_allowed_users() to authenticated;

-- Privilege & owner-only enforcement assertions (rolls back entire migration on any failure)
do $$
declare
    v_rec record;
    v_allowed boolean;
begin
    if not has_function_privilege('authenticated', 'public.owner_list_allowed_users()', 'EXECUTE') then
        raise exception 'Expected authenticated role to execute public.owner_list_allowed_users()';
    end if;
    if has_function_privilege('anon', 'public.owner_list_allowed_users()', 'EXECUTE') then
        raise exception 'Expected anon role NOT to execute public.owner_list_allowed_users()';
    end if;
    if has_function_privilege('public', 'public.owner_list_allowed_users()', 'EXECUTE') then
        raise exception 'Expected public role NOT to execute public.owner_list_allowed_users()';
    end if;

    -- 1. Unauthenticated caller must be denied
    perform set_config('request.jwt.claims', '', true);
    v_allowed := false;
    begin
        perform 1 from public.owner_list_allowed_users() limit 1;
        v_allowed := true;
    exception
        when raise_exception then
            if sqlerrm <> 'Access denied.' then
                raise;
            end if;
    end;
    if v_allowed then
        raise exception 'Security regression: unauthenticated caller could execute owner_list_allowed_users()';
    end if;

    -- 2. Test every allowlisted account at AAL1 and AAL2
    for v_rec in
        select a.user_id, a.role, a.is_owner
          from public.allowed_users a
         where a.user_id is not null
    loop
        -- AAL1: everyone (including owner) must be denied
        perform set_config(
            'request.jwt.claims',
            jsonb_build_object('sub', v_rec.user_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
            true
        );
        v_allowed := false;
        begin
            perform 1 from public.owner_list_allowed_users() limit 1;
            v_allowed := true;
        exception
            when raise_exception then
                if sqlerrm <> 'Access denied.' then
                    raise;
                end if;
        end;
        if v_allowed then
            raise exception 'Security regression: AAL1 user % could execute owner_list_allowed_users()', v_rec.user_id;
        end if;

        -- AAL2: ONLY is_owner customer may succeed; non-owner customers and auditor must be denied
        perform set_config(
            'request.jwt.claims',
            jsonb_build_object('sub', v_rec.user_id::text, 'role', 'authenticated', 'aal', 'aal2')::text,
            true
        );
        if v_rec.role = 'customer' and v_rec.is_owner then
            perform 1 from public.owner_list_allowed_users() limit 1;
        else
            v_allowed := false;
            begin
                perform 1 from public.owner_list_allowed_users() limit 1;
                v_allowed := true;
            exception
                when raise_exception then
                    if sqlerrm <> 'Access denied.' then
                        raise;
                    end if;
            end;
            if v_allowed then
                raise exception 'Security regression: non-owner (%) user % could execute owner_list_allowed_users()', v_rec.role, v_rec.user_id;
            end if;
        end if;
    end loop;

    perform set_config('request.jwt.claims', '', true);
end;
$$;

commit;
