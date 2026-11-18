-- =========================================================
-- ShotDropVN — Fix PL/pgSQL OUT variable vs column ambiguity (42702)
-- in get_my_profile() and update_my_profile(...)
-- =========================================================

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
#variable_conflict use_column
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
    on conflict on constraint profiles_pkey do nothing;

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

revoke all on function public.get_my_profile() from public, anon;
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
#variable_conflict use_column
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
    on conflict on constraint profiles_pkey do nothing;

    update public.profiles pr
    set
        display_name = coalesce(nullif(trim(p_display_name), ''), pr.display_name),
        username = case when p_username is not null then cleaned_username else pr.username end,
        studio_name = case when p_studio_name is not null then nullif(trim(p_studio_name), '') else pr.studio_name end,
        phone_or_zalo = case when p_phone_or_zalo is not null then nullif(trim(p_phone_or_zalo), '') else pr.phone_or_zalo end,
        phone = case when p_phone_or_zalo is not null and norm_phone is not null then norm_phone else pr.phone end,
        updated_at = now()
    where pr.id = uid;

    return query select * from public.get_my_profile();
end;
$$;

revoke all on function public.update_my_profile(text, text, text, text) from public, anon;
grant execute on function public.update_my_profile(text, text, text, text) to authenticated;
