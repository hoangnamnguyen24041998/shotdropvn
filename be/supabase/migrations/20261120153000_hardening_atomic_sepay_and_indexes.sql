-- =========================================================
-- ShotDropVN — Backend Security, Atomic SePay Webhook RPC & Index Hardening
-- Applies supabase & supabase-postgres-best-practices audit findings:
--   1. Atomic process_sepay_webhook() RPC (eliminates retry payment loss &
--      concurrent subscription extension race conditions).
--   2. Advisory lock on create_pro_payment_order() to prevent duplicate pending orders.
--   3. Least-privilege REVOKE ALL before minimal GRANTs on profiles & subscriptions.
--   4. Protect authenticated-owned sessions/photos/avatars while preserving Guest Mode.
--   5. Switch get_my_entitlements() to SECURITY INVOKER + authenticated-only.
--   6. Safe handle_new_shotdrop_user() trigger & update_my_profile() phone hygiene.
--   7. Missing partial indexes for hot guest session queries & unprocessed webhooks.
-- =========================================================

-- ---------------------------------------------------------
-- 1. Least-Privilege Grants on Profiles & Subscriptions
-- ---------------------------------------------------------
revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update on public.profiles to authenticated;

revoke all on public.subscriptions from public, anon, authenticated;
grant select on public.subscriptions to authenticated;

-- ---------------------------------------------------------
-- 2. Harden Owned Sessions, Photos & Storage (Preserving Guest Mode)
-- ---------------------------------------------------------
-- Signed-in users' sessions (owner_id IS NOT NULL) can ONLY be updated/deleted by their owner.
-- Guest sessions (owner_id IS NULL) remain usable for frictionless unauthenticated shooting.
drop policy if exists "sessions_insert_public" on public.sessions;
create policy "sessions_insert_public"
    on public.sessions for insert
    to anon, authenticated
    with check (owner_id is null or owner_id = (select auth.uid()));

drop policy if exists "sessions_update_public" on public.sessions;
create policy "sessions_update_public"
    on public.sessions for update
    to anon, authenticated
    using (owner_id is null or owner_id = (select auth.uid()))
    with check (owner_id is null or owner_id = (select auth.uid()));

drop policy if exists "sessions_delete_public" on public.sessions;
create policy "sessions_delete_public"
    on public.sessions for delete
    to anon, authenticated
    using (owner_id is null or owner_id = (select auth.uid()));

drop policy if exists "photos_insert_public" on public.photos;
create policy "photos_insert_public"
    on public.photos for insert
    to anon, authenticated
    with check (
        exists (
            select 1
            from public.sessions s
            where s.id = photos.session_id
              and (s.owner_id is null or s.owner_id = (select auth.uid()))
        )
    );

drop policy if exists "photos_update_public" on public.photos;
create policy "photos_update_public"
    on public.photos for update
    to anon, authenticated
    using (
        exists (
            select 1
            from public.sessions s
            where s.id = photos.session_id
              and (s.owner_id is null or s.owner_id = (select auth.uid()))
        )
    )
    with check (
        exists (
            select 1
            from public.sessions s
            where s.id = photos.session_id
              and (s.owner_id is null or s.owner_id = (select auth.uid()))
        )
    );

drop policy if exists "photos_delete_public" on public.photos;
create policy "photos_delete_public"
    on public.photos for delete
    to anon, authenticated
    using (
        exists (
            select 1
            from public.sessions s
            where s.id = photos.session_id
              and (s.owner_id is null or s.owner_id = (select auth.uid()))
        )
    );

-- Protect user avatars (`avatars/<uid>/*`) and owned session folders in Storage
drop policy if exists "storage_shotdrop_insert_public" on storage.objects;
create policy "storage_shotdrop_insert_public"
    on storage.objects for insert
    to anon, authenticated
    with check (
        bucket_id = 'shotdrop_photos'
        and (
            (
                split_part(name, '/', 1) = 'avatars'
                and (select auth.uid()) is not null
                and split_part(name, '/', 2) = (select auth.uid())::text
            )
            or (
                split_part(name, '/', 1) <> 'avatars'
                and exists (
                    select 1
                    from public.sessions s
                    where s.id::text = split_part(name, '/', 1)
                      and (s.owner_id is null or s.owner_id = (select auth.uid()))
                )
            )
        )
    );

drop policy if exists "storage_shotdrop_update_public" on storage.objects;
create policy "storage_shotdrop_update_public"
    on storage.objects for update
    to anon, authenticated
    using (
        bucket_id = 'shotdrop_photos'
        and (
            (
                split_part(name, '/', 1) = 'avatars'
                and (select auth.uid()) is not null
                and split_part(name, '/', 2) = (select auth.uid())::text
            )
            or (
                split_part(name, '/', 1) <> 'avatars'
                and exists (
                    select 1
                    from public.sessions s
                    where s.id::text = split_part(name, '/', 1)
                      and (s.owner_id is null or s.owner_id = (select auth.uid()))
                )
            )
        )
    )
    with check (bucket_id = 'shotdrop_photos');

drop policy if exists "storage_shotdrop_delete_public" on storage.objects;
create policy "storage_shotdrop_delete_public"
    on storage.objects for delete
    to anon, authenticated
    using (
        bucket_id = 'shotdrop_photos'
        and (
            (
                split_part(name, '/', 1) = 'avatars'
                and (select auth.uid()) is not null
                and split_part(name, '/', 2) = (select auth.uid())::text
            )
            or (
                split_part(name, '/', 1) <> 'avatars'
                and exists (
                    select 1
                    from public.sessions s
                    where s.id::text = split_part(name, '/', 1)
                      and (s.owner_id is null or s.owner_id = (select auth.uid()))
                )
            )
        )
    );

-- ---------------------------------------------------------
-- 3. Switch get_my_entitlements() to SECURITY INVOKER
-- ---------------------------------------------------------
create or replace function public.get_my_entitlements()
returns table (
    plan text,
    status text,
    max_active_sessions integer,
    max_photos_per_session integer,
    allow_desktop_sync boolean,
    allow_watermark_off boolean,
    expires_at timestamptz
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
    sub record;
begin
    if uid is null then
        return query
        select 'free'::text, 'active'::text, 1, 80, false, false, null::timestamptz;
        return;
    end if;

    select s.plan, s.status, s.max_active_sessions, s.max_photos_per_session,
           s.allow_desktop_sync, s.allow_watermark_off, s.expires_at
    into sub
    from public.subscriptions s
    where s.user_id = uid;

    if not found or sub.status <> 'active' or (sub.expires_at is not null and sub.expires_at < now()) then
        return query
        select 'free'::text, 'active'::text, 1, 80, false, false, null::timestamptz;
        return;
    end if;

    if sub.plan = 'pro' then
        return query
        select
            'pro'::text,
            sub.status,
            greatest(sub.max_active_sessions, 20),
            sub.max_photos_per_session,
            true,
            true,
            sub.expires_at;
        return;
    end if;

    return query
    select
        sub.plan,
        sub.status,
        sub.max_active_sessions,
        sub.max_photos_per_session,
        sub.allow_desktop_sync,
        sub.allow_watermark_off,
        sub.expires_at;
end;
$$;

revoke all on function public.get_my_entitlements() from public, anon;
grant execute on function public.get_my_entitlements() to authenticated;

-- Enforce auto_end_at & owner_id check in claim_pairing_session()
create or replace function public.claim_pairing_session(p_pairing_code text)
returns setof public.sessions
language sql
security definer
set search_path = public
as $$
    select s.*
    from public.sessions s
    where upper(s.pairing_code) = upper(trim(p_pairing_code))
      and s.is_active = true
      and s.ended_at is null
      and (s.auto_end_at is null or s.auto_end_at > now())
      and (s.owner_id is null or s.owner_id = (select auth.uid()))
    limit 1;
$$;

revoke all on function public.claim_pairing_session(text) from public;
grant execute on function public.claim_pairing_session(text) to anon, authenticated;

-- ---------------------------------------------------------
-- 4. Collision-Safe Auth Signup Trigger & Phone Hygiene
-- ---------------------------------------------------------
create or replace function public.handle_new_shotdrop_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    meta_username text;
    meta_phone text;
    meta_name text;
    meta_studio text;
    meta_avatar text;
    provider_name text;
begin
    meta_username := nullif(
        regexp_replace(lower(trim(coalesce(new.raw_user_meta_data ->> 'username', ''))), '[^a-z0-9._-]', '', 'g'),
        ''
    );
    meta_phone := nullif(trim(coalesce(new.phone, new.raw_user_meta_data ->> 'phone', '')), '');
    meta_name := nullif(trim(coalesce(
        new.raw_user_meta_data ->> 'full_name',
        new.raw_user_meta_data ->> 'name',
        meta_username,
        split_part(coalesce(new.email, ''), '@', 1),
        meta_phone,
        'Nhiếp ảnh gia'
    )), '');
    meta_studio := nullif(trim(coalesce(new.raw_user_meta_data ->> 'studio_name', '')), '');
    meta_avatar := nullif(trim(coalesce(
        new.raw_user_meta_data ->> 'avatar_url',
        new.raw_user_meta_data ->> 'picture',
        ''
    )), '');
    provider_name := coalesce(
        nullif(trim(coalesce(new.raw_app_meta_data ->> 'provider', '')), ''),
        case when new.phone is not null and new.email is null then 'phone' else 'email' end
    );

    begin
        insert into public.profiles (
            id, email, display_name, username, phone, studio_name, phone_or_zalo, avatar_url, auth_method
        )
        values (
            new.id, new.email, meta_name, meta_username, meta_phone, meta_studio, meta_phone, meta_avatar, provider_name
        )
        on conflict (id) do update
        set email       = coalesce(excluded.email, public.profiles.email),
            phone       = coalesce(excluded.phone, public.profiles.phone),
            avatar_url  = coalesce(excluded.avatar_url, public.profiles.avatar_url),
            auth_method = coalesce(excluded.auth_method, public.profiles.auth_method),
            updated_at  = now();
    exception
        when unique_violation then
            -- Never abort auth signup if username/phone collides with another user
            insert into public.profiles (
                id, email, display_name, studio_name, avatar_url, auth_method
            )
            values (
                new.id, new.email, meta_name, meta_studio, meta_avatar, provider_name
            )
            on conflict (id) do nothing;
    end;

    insert into public.subscriptions (
        user_id, plan, status, max_active_sessions, max_photos_per_session,
        allow_desktop_sync, allow_watermark_off
    )
    values (new.id, 'free', 'active', 1, 80, false, false)
    on conflict (user_id) do nothing;

    return new;
end;
$$;

revoke all on function public.handle_new_shotdrop_user() from public, anon, authenticated;

-- Stop mutating verified profiles.phone with unverified p_phone_or_zalo
create or replace function public.update_my_profile(
    p_display_name  text default null,
    p_username      text default null,
    p_studio_name   text default null,
    p_phone_or_zalo text default null
)
returns table (
    id            uuid,
    email         text,
    username      text,
    display_name  text,
    studio_name   text,
    phone         text,
    phone_or_zalo text,
    avatar_url    text,
    auth_method   text
)
language plpgsql
security definer
set search_path = public, auth
as $$
#variable_conflict use_column
declare
    uid uuid := auth.uid();
    clean_username text;
begin
    if uid is null then
        raise exception 'Bạn cần đăng nhập để cập nhật hồ sơ.';
    end if;

    if p_username is not null then
        clean_username := nullif(
            regexp_replace(lower(trim(p_username)), '[^a-z0-9._-]', '', 'g'),
            ''
        );
        if clean_username is not null then
            if length(clean_username) < 3 or length(clean_username) > 30 then
                raise exception 'Username phải từ 3–30 ký tự (chữ thường, số, ., _, -)';
            end if;
            if exists (
                select 1 from public.profiles pr
                where lower(pr.username) = clean_username
                  and pr.id <> uid
            ) then
                raise exception 'Tên tài khoản @% đã có người sử dụng.', clean_username;
            end if;
        end if;
    end if;

    insert into public.profiles (id, display_name)
    values (uid, coalesce(nullif(trim(coalesce(p_display_name, '')), ''), 'Nhiếp ảnh gia'))
    on conflict on constraint profiles_pkey do nothing;

    update public.profiles pr
    set display_name  = coalesce(nullif(trim(coalesce(p_display_name, '')), ''), pr.display_name),
        username      = case when p_username is not null then clean_username else pr.username end,
        studio_name   = case when p_studio_name is not null then nullif(trim(p_studio_name), '') else pr.studio_name end,
        phone_or_zalo = case when p_phone_or_zalo is not null then nullif(trim(p_phone_or_zalo), '') else pr.phone_or_zalo end,
        updated_at    = now()
    where pr.id = uid;

    return query select * from public.get_my_profile();
end;
$$;

revoke all on function public.update_my_profile(text, text, text, text) from public, anon;
grant execute on function public.update_my_profile(text, text, text, text) to authenticated;

-- ---------------------------------------------------------
-- 5. Advisory Lock in create_pro_payment_order()
-- ---------------------------------------------------------
create or replace function public.create_pro_payment_order(p_months integer default 1)
returns public.pro_payment_orders
language plpgsql
security definer
set search_path = public
as $$
declare
    v_uid          uuid := auth.uid();
    v_months       integer := greatest(1, least(coalesce(p_months, 1), 12));
    v_cfg          public.payment_config%rowtype;
    v_bank_code    text;
    v_account_no   text;
    v_holder       text;
    v_needs_sevqr  boolean;
    v_amount       integer;
    v_existing     public.pro_payment_orders%rowtype;
    v_created      public.pro_payment_orders%rowtype;
    v_chars        constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_suffix       text;
    v_code         text;
    v_attempt      integer := 0;
    v_i            integer;
begin
    if v_uid is null then
        raise exception 'Vui lòng đăng nhập để nâng cấp gói Pro.';
    end if;

    -- Serialize concurrent order creation for the same user
    perform pg_advisory_xact_lock(hashtextextended('create_pro_order:' || v_uid::text, 0));

    select * into v_cfg from public.payment_config where id = 1;
    v_bank_code := btrim(coalesce(v_cfg.bank_code, ''));
    v_account_no := regexp_replace(coalesce(v_cfg.account_number, ''), '\s+', '', 'g');
    v_holder := upper(btrim(coalesce(v_cfg.account_holder, '')));

    if not found or v_bank_code = '' or v_account_no = '' then
        raise exception 'Cổng thanh toán VietQR SePay chưa cấu hình tài khoản ngân hàng nhận tiền.';
    end if;

    v_needs_sevqr := upper(v_bank_code) in ('VIETINBANK', 'ICB', 'CTG');
    v_amount := v_cfg.pro_monthly_amount * v_months;

    update public.pro_payment_orders
    set status = 'expired',
        updated_at = now()
    where user_id = v_uid
      and status = 'pending'
      and expires_at < now();

    select * into v_existing
    from public.pro_payment_orders
    where user_id = v_uid
      and status = 'pending'
      and months = v_months
      and amount_vnd = v_amount
      and upper(bank_code) = upper(v_bank_code)
      and account_number = v_account_no
      and (not v_needs_sevqr or order_code like 'SEVQR %')
      and expires_at > now() + interval '2 minutes'
    order by created_at desc
    limit 1;

    if found then
        return v_existing;
    end if;

    loop
        v_attempt := v_attempt + 1;
        if v_attempt > 20 then
            raise exception 'Không tạo được mã đơn thanh toán, vui lòng thử lại.';
        end if;

        v_suffix := '';
        for v_i in 1..6 loop
            v_suffix := v_suffix || substr(v_chars, 1 + floor(random() * length(v_chars))::integer, 1);
        end loop;

        if v_needs_sevqr then
            v_code := 'SEVQR ' || upper(btrim(v_cfg.order_prefix)) || v_suffix;
        else
            v_code := upper(btrim(v_cfg.order_prefix)) || v_suffix;
        end if;

        begin
            insert into public.pro_payment_orders (
                user_id, order_code, plan, months, amount_vnd, status,
                bank_code, account_number, account_holder, expires_at
            )
            values (
                v_uid, v_code, 'pro', v_months, v_amount, 'pending',
                v_bank_code, v_account_no, v_holder, now() + interval '30 minutes'
            )
            returning * into v_created;

            return v_created;
        exception
            when unique_violation then
                -- Retry with another random suffix
        end;
    end loop;
end;
$$;

revoke all on function public.create_pro_payment_order(integer) from public, anon;
grant execute on function public.create_pro_payment_order(integer) to authenticated;

-- ---------------------------------------------------------
-- 6. Atomic SePay Webhook Processor RPC (service_role ONLY)
-- ---------------------------------------------------------
create or replace function public.process_sepay_webhook(
    p_sepay_transaction_id text,
    p_gateway              text,
    p_transaction_date     text,
    p_account_number       text,
    p_sub_account          text,
    p_payment_code         text,
    p_content              text,
    p_transfer_type        text,
    p_description          text,
    p_transfer_amount      numeric,
    p_accumulated          numeric,
    p_reference_code       text,
    p_raw_payload          jsonb,
    p_candidate_codes      text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_tx             public.sepay_transactions%rowtype;
    v_cfg            public.payment_config%rowtype;
    v_duration_days  integer := 30;
    v_order          public.pro_payment_orders%rowtype;
    v_expected_acc   text;
    v_received_acc   text;
    v_received_sub   text;
    v_added_days     integer;
    v_new_expires    timestamptz;
    v_now            timestamptz := now();
begin
    -- 1. Idempotently insert transaction audit row and lock it for this tx
    insert into public.sepay_transactions (
        sepay_transaction_id, gateway, transaction_date, account_number, sub_account,
        payment_code, content, transfer_type, description, transfer_amount,
        accumulated, reference_code, raw_payload, processed
    )
    values (
        p_sepay_transaction_id, p_gateway, p_transaction_date, p_account_number, p_sub_account,
        p_payment_code, p_content, p_transfer_type, p_description, p_transfer_amount,
        p_accumulated, p_reference_code, p_raw_payload, false
    )
    on conflict (sepay_transaction_id) do nothing;

    select * into v_tx
    from public.sepay_transactions
    where sepay_transaction_id = p_sepay_transaction_id
    for update;

    if v_tx.processed then
        return jsonb_build_object(
            'success', true,
            'transactionId', p_sepay_transaction_id,
            'duplicate', true,
            'upgraded', false
        );
    end if;

    if p_transfer_type <> 'in' then
        update public.sepay_transactions
        set processed = true
        where id = v_tx.id;

        return jsonb_build_object(
            'success', true,
            'transactionId', p_sepay_transaction_id,
            'upgraded', false,
            'reason', 'not_incoming'
        );
    end if;

    if p_candidate_codes is null or array_length(p_candidate_codes, 1) is null then
        update public.sepay_transactions
        set processed = true
        where id = v_tx.id;

        return jsonb_build_object(
            'success', true,
            'transactionId', p_sepay_transaction_id,
            'upgraded', false,
            'reason', 'no_matching_order_code'
        );
    end if;

    select * into v_cfg from public.payment_config where id = 1;
    if found and v_cfg.pro_duration_days >= 1 then
        v_duration_days := v_cfg.pro_duration_days;
    end if;

    -- 2. Lock matching order row (matches exact order_code candidates)
    select * into v_order
    from public.pro_payment_orders
    where order_code = any(p_candidate_codes)
    order by created_at desc
    limit 1
    for update;

    if not found then
        update public.sepay_transactions
        set processed = true
        where id = v_tx.id;

        return jsonb_build_object(
            'success', true,
            'transactionId', p_sepay_transaction_id,
            'upgraded', false,
            'reason', 'order_not_found'
        );
    end if;

    if v_order.status = 'paid' then
        update public.sepay_transactions
        set matched_order_id = v_order.id,
            matched_user_id  = v_order.user_id,
            processed        = true
        where id = v_tx.id;

        return jsonb_build_object(
            'success', true,
            'transactionId', p_sepay_transaction_id,
            'orderCode', v_order.order_code,
            'upgraded', false,
            'reason', 'order_already_paid'
        );
    end if;

    if v_order.status = 'cancelled' then
        update public.sepay_transactions
        set matched_order_id = v_order.id,
            matched_user_id  = v_order.user_id,
            processed        = true
        where id = v_tx.id;

        return jsonb_build_object(
            'success', true,
            'transactionId', p_sepay_transaction_id,
            'orderCode', v_order.order_code,
            'upgraded', false,
            'reason', 'order_cancelled'
        );
    end if;

    -- 3. Strict receiving account verification (fails closed if accountNumber missing)
    v_expected_acc := regexp_replace(coalesce(v_order.account_number, ''), '\s+', '', 'g');
    v_received_acc := regexp_replace(coalesce(p_account_number, ''), '\s+', '', 'g');
    v_received_sub := regexp_replace(coalesce(p_sub_account, ''), '\s+', '', 'g');

    if v_expected_acc <> '' and v_received_acc <> v_expected_acc and v_received_sub <> v_expected_acc then
        update public.sepay_transactions
        set matched_order_id = v_order.id,
            matched_user_id  = v_order.user_id,
            processed        = true
        where id = v_tx.id;

        return jsonb_build_object(
            'success', true,
            'transactionId', p_sepay_transaction_id,
            'orderCode', v_order.order_code,
            'upgraded', false,
            'reason', 'account_mismatch'
        );
    end if;

    -- 4. Verify transfer amount covers the order amount
    if p_transfer_amount < v_order.amount_vnd then
        update public.sepay_transactions
        set matched_order_id = v_order.id,
            matched_user_id  = v_order.user_id,
            processed        = true
        where id = v_tx.id;

        return jsonb_build_object(
            'success', true,
            'transactionId', p_sepay_transaction_id,
            'orderCode', v_order.order_code,
            'upgraded', false,
            'reason', 'insufficient_amount',
            'expectedAmount', v_order.amount_vnd,
            'transferAmount', p_transfer_amount
        );
    end if;

    -- 5. Atomically mark order paid + upsert/extend Pro subscription + mark tx processed
    update public.pro_payment_orders
    set status               = 'paid',
        sepay_transaction_id = p_sepay_transaction_id,
        paid_amount          = round(p_transfer_amount)::integer,
        paid_at              = v_now,
        updated_at           = v_now
    where id = v_order.id;

    v_added_days := greatest(1, coalesce(v_order.months, 1)) * v_duration_days;

    insert into public.subscriptions (
        user_id, plan, status, max_active_sessions, max_photos_per_session,
        allow_desktop_sync, allow_watermark_off, expires_at, updated_at
    )
    values (
        v_order.user_id, 'pro', 'active', 20, null,
        true, true, v_now + make_interval(days => v_added_days), v_now
    )
    on conflict (user_id) do update
    set plan                   = 'pro',
        status                 = 'active',
        max_active_sessions    = greatest(public.subscriptions.max_active_sessions, 20),
        max_photos_per_session = null,
        allow_desktop_sync     = true,
        allow_watermark_off    = true,
        expires_at             = greatest(
            case
                when public.subscriptions.plan = 'pro'
                     and public.subscriptions.status = 'active'
                     and public.subscriptions.expires_at is not null
                then public.subscriptions.expires_at
                else v_now
            end,
            v_now
        ) + make_interval(days => v_added_days),
        updated_at             = v_now
    returning expires_at into v_new_expires;

    update public.sepay_transactions
    set matched_order_id = v_order.id,
        matched_user_id  = v_order.user_id,
        processed        = true
    where id = v_tx.id;

    return jsonb_build_object(
        'success', true,
        'transactionId', p_sepay_transaction_id,
        'orderCode', v_order.order_code,
        'userId', v_order.user_id,
        'upgraded', true,
        'plan', 'pro',
        'expiresAt', v_new_expires
    );
end;
$$;

revoke all on function public.process_sepay_webhook(text, text, text, text, text, text, text, text, text, numeric, numeric, text, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.process_sepay_webhook(text, text, text, text, text, text, text, text, text, numeric, numeric, text, jsonb, text[]) to service_role;

-- ---------------------------------------------------------
-- 7. Missing & Improved Partial Indexes
-- ---------------------------------------------------------
create index if not exists sessions_active_created_at_idx
    on public.sessions (created_at desc)
    where is_active = true and ended_at is null;

create index if not exists sepay_transactions_unprocessed_idx
    on public.sepay_transactions (created_at desc)
    where processed = false;
