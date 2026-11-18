-- =========================================================
-- ShotDropVN — Full Authentication Profiles (Email, Username, Phone, OAuth)
-- Idempotent migration: safe to run multiple times.
-- =========================================================

-- ---------------------------------------------------------
-- 1. Extend public.profiles for username, phone, avatar & auth method
-- ---------------------------------------------------------
alter table public.profiles
    add column if not exists username text default null,
    add column if not exists phone text default null,
    add column if not exists avatar_url text default null,
    add column if not exists auth_method text not null default 'email';

create unique index if not exists profiles_username_uidx
    on public.profiles (lower(username))
    where username is not null and length(trim(username)) > 0;

create unique index if not exists profiles_phone_uidx
    on public.profiles (phone)
    where phone is not null and length(trim(phone)) > 0;

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
    on public.profiles for insert
    to authenticated
    with check ((select auth.uid()) = id);

-- ---------------------------------------------------------
-- 2. Normalize VN phone numbers consistently (09xx -> +849xx)
-- ---------------------------------------------------------
create or replace function public.normalize_shotdrop_phone(raw_phone text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
    cleaned text;
begin
    if raw_phone is null then
        return null;
    end if;
    cleaned := regexp_replace(trim(raw_phone), '[^0-9+]', '', 'g');
    if cleaned = '' then
        return null;
    end if;
    if left(cleaned, 1) = '+' then
        return cleaned;
    end if;
    if left(cleaned, 2) = '84' and length(cleaned) >= 10 then
        return '+' || cleaned;
    end if;
    if left(cleaned, 1) = '0' and length(cleaned) >= 9 then
        return '+84' || substr(cleaned, 2);
    end if;
    return '+' || cleaned;
end;
$$;

-- ---------------------------------------------------------
-- 3. Update auth signup trigger to persist metadata cleanly
-- ---------------------------------------------------------
create or replace function public.handle_new_shotdrop_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_username text;
    v_phone text;
    v_display_name text;
    v_studio_name text;
    v_avatar_url text;
    v_auth_method text;
begin
    v_username := nullif(
        lower(regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', ''), '[^a-zA-Z0-9._-]', '', 'g')),
        ''
    );
    v_phone := public.normalize_shotdrop_phone(
        coalesce(new.phone, new.raw_user_meta_data ->> 'phone')
    );
    v_display_name := coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
        nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
        v_username,
        nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
        v_phone,
        'Nhiếp ảnh gia'
    );
    v_studio_name := nullif(trim(new.raw_user_meta_data ->> 'studio_name'), '');
    v_avatar_url := coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
        nullif(trim(new.raw_user_meta_data ->> 'picture'), '')
    );
    v_auth_method := coalesce(
        nullif(trim(new.raw_app_meta_data ->> 'provider'), ''),
        case when v_phone is not null and new.email is null then 'phone' else 'email' end
    );

    insert into public.profiles (
        id,
        email,
        username,
        phone,
        phone_or_zalo,
        display_name,
        studio_name,
        avatar_url,
        auth_method
    )
    values (
        new.id,
        new.email,
        v_username,
        v_phone,
        v_phone,
        v_display_name,
        v_studio_name,
        v_avatar_url,
        v_auth_method
    )
    on conflict (id) do update set
        email = coalesce(excluded.email, public.profiles.email),
        phone = coalesce(excluded.phone, public.profiles.phone),
        avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
        auth_method = coalesce(excluded.auth_method, public.profiles.auth_method),
        updated_at = now();

    insert into public.subscriptions (
        user_id,
        plan,
        status,
        max_active_sessions,
        max_photos_per_session,
        allow_desktop_sync,
        allow_watermark_off
    )
    values (new.id, 'free', 'active', 1, 80, false, false)
    on conflict (user_id) do nothing;

    return new;
end;
$$;

drop trigger if exists on_shotdrop_auth_user_created on auth.users;
create trigger on_shotdrop_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_shotdrop_user();

-- ---------------------------------------------------------
-- 4. RPC: Resolve Email / @username / SĐT -> login target
-- ---------------------------------------------------------
create or replace function public.resolve_login_identifier(p_identifier text)
returns table (
    resolved_email text,
    resolved_phone text,
    username text,
    display_name text,
    auth_method text
)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
    cleaned text := trim(coalesce(p_identifier, ''));
    uname text;
    norm_phone text;
begin
    if cleaned = '' then
        return;
    end if;

    if position('@' in cleaned) > 1 then
        return query
        select
            u.email::text,
            coalesce(p.phone, u.phone)::text,
            p.username::text,
            coalesce(p.display_name, split_part(u.email, '@', 1))::text,
            coalesce(p.auth_method, 'email')::text
        from auth.users u
        left join public.profiles p on p.id = u.id
        where lower(u.email) = lower(cleaned)
        limit 1;
        return;
    end if;

    uname := lower(regexp_replace(cleaned, '^@+', ''));
    norm_phone := public.normalize_shotdrop_phone(cleaned);

    return query
    select
        u.email::text,
        coalesce(p.phone, u.phone)::text,
        p.username::text,
        coalesce(p.display_name, p.username, split_part(coalesce(u.email, ''), '@', 1))::text,
        coalesce(p.auth_method, 'email')::text
    from public.profiles p
    join auth.users u on u.id = p.id
    where (uname <> '' and lower(p.username) = uname)
       or (norm_phone is not null and (p.phone = norm_phone or u.phone = norm_phone))
    limit 1;
end;
$$;

grant execute on function public.resolve_login_identifier(text) to anon, authenticated;

-- ---------------------------------------------------------
-- 5. RPC: Get & Update My Profile (self-service across Mobile/Web/Desktop)
-- ---------------------------------------------------------
create or replace function public.get_my_profile()
returns table (
    id uuid,
    email text,
    username text,
    display_name text,
    studio_name text,
    phone text,
    phone_or_zalo text,
    avatar_url text,
    auth_method text
)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
    uid uuid := auth.uid();
    u record;
begin
    if uid is null then
        return;
    end if;

    select au.id, au.email, au.phone, au.raw_user_meta_data, au.raw_app_meta_data
      into u
      from auth.users au
     where au.id = uid;

    if not found then
        return;
    end if;

    insert into public.profiles (id, email, phone, display_name, avatar_url, auth_method)
    values (
        u.id,
        u.email,
        public.normalize_shotdrop_phone(u.phone),
        coalesce(
            nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
            nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
            nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
            u.phone,
            'Nhiếp ảnh gia'
        ),
        coalesce(
            nullif(trim(u.raw_user_meta_data ->> 'avatar_url'), ''),
            nullif(trim(u.raw_user_meta_data ->> 'picture'), '')
        ),
        coalesce(nullif(trim(u.raw_app_meta_data ->> 'provider'), ''), 'email')
    )
    on conflict (id) do nothing;

    return query
    select
        p.id,
        coalesce(p.email, u.email)::text,
        p.username::text,
        p.display_name::text,
        p.studio_name::text,
        coalesce(p.phone, u.phone)::text,
        p.phone_or_zalo::text,
        p.avatar_url::text,
        p.auth_method::text
    from public.profiles p
    where p.id = uid;
end;
$$;

grant execute on function public.get_my_profile() to authenticated;

create or replace function public.update_my_profile(
    p_display_name text default null,
    p_username text default null,
    p_studio_name text default null,
    p_phone_or_zalo text default null
)
returns table (
    id uuid,
    email text,
    username text,
    display_name text,
    studio_name text,
    phone text,
    phone_or_zalo text,
    avatar_url text,
    auth_method text
)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
    uid uuid := auth.uid();
    cleaned_username text;
    norm_phone text;
begin
    if uid is null then
        raise exception 'Bạn cần đăng nhập để cập nhật hồ sơ.';
    end if;

    if p_username is not null then
        cleaned_username := nullif(
            lower(regexp_replace(trim(p_username), '[^a-zA-Z0-9._-]', '', 'g')),
            ''
        );
        if cleaned_username is not null and exists (
            select 1 from public.profiles pr
            where lower(pr.username) = cleaned_username
              and pr.id <> uid
        ) then
            raise exception 'Tên tài khoản @% đã có người sử dụng.', cleaned_username;
        end if;
    end if;

    norm_phone := public.normalize_shotdrop_phone(p_phone_or_zalo);

    insert into public.profiles (id)
    values (uid)
    on conflict (id) do nothing;

    update public.profiles
    set
        display_name = coalesce(nullif(trim(p_display_name), ''), display_name),
        username = case when p_username is not null then cleaned_username else username end,
        studio_name = case when p_studio_name is not null then nullif(trim(p_studio_name), '') else studio_name end,
        phone_or_zalo = case when p_phone_or_zalo is not null then nullif(trim(p_phone_or_zalo), '') else phone_or_zalo end,
        phone = case when p_phone_or_zalo is not null and norm_phone is not null then norm_phone else phone end,
        updated_at = now()
    where public.profiles.id = uid;

    return query select * from public.get_my_profile();
end;
$$;

grant execute on function public.update_my_profile(text, text, text, text) to authenticated;
