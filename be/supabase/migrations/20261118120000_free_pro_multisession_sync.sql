-- =========================================================
-- ShotDropVN — Free / Pro Plans, Multi-Session & Desktop 2-Way Sync
-- Keeps Supabase Storage bucket `shotdrop_photos` (no R2 needed).
-- Idempotent migration: safe to run multiple times.
-- =========================================================

-- ---------------------------------------------------------
-- 1. User Profiles & Free/Pro Subscriptions
-- ---------------------------------------------------------
create table if not exists public.profiles (
    id            uuid primary key references auth.users (id) on delete cascade,
    email         text,
    display_name  text,
    studio_name   text,
    phone_or_zalo text,
    logo_url      text,
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now()
);

create table if not exists public.subscriptions (
    user_id                 uuid primary key references auth.users (id) on delete cascade,
    plan                    text not null default 'free' check (plan in ('free', 'pro')),
    status                  text not null default 'active' check (status in ('active', 'expired')),
    max_active_sessions     integer not null default 1 check (max_active_sessions >= 1),
    max_photos_per_session  integer default 80,
    allow_desktop_sync      boolean not null default false,
    allow_watermark_off     boolean not null default false,
    expires_at              timestamptz default null,
    updated_at              timestamptz not null default now()
);

alter table public.profiles      enable row level security;
alter table public.subscriptions enable row level security;

grant select, insert, update on public.profiles to authenticated;
grant select on public.subscriptions to authenticated;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
    on public.profiles for select
    to authenticated
    using ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
    on public.profiles for update
    to authenticated
    using ((select auth.uid()) = id)
    with check ((select auth.uid()) = id);

drop policy if exists "subscriptions_select_own" on public.subscriptions;
create policy "subscriptions_select_own"
    on public.subscriptions for select
    to authenticated
    using ((select auth.uid()) = user_id);

-- Auto-create profile + free subscription when a new auth user signs up
create or replace function public.handle_new_shotdrop_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    insert into public.profiles (id, email, display_name)
    values (
        new.id,
        new.email,
        coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'user'), '@', 1))
    )
    on conflict (id) do nothing;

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
-- 2. Extend Sessions for Ownership, Pairing & Studio Controls
-- ---------------------------------------------------------
alter table public.sessions
    add column if not exists owner_id uuid references auth.users (id) on delete set null,
    add column if not exists pairing_code text default null,
    add column if not exists require_approval boolean not null default false,
    add column if not exists pin_code text default null,
    add column if not exists watermark_enabled boolean not null default true;

create unique index if not exists sessions_pairing_code_uidx
    on public.sessions (upper(pairing_code))
    where pairing_code is not null;

create index if not exists sessions_owner_id_active_idx
    on public.sessions (owner_id, is_active, created_at desc);

-- ---------------------------------------------------------
-- 3. Extend Photos for Source Tracking & 2-Way Anti-Loop Sync
-- ---------------------------------------------------------
alter table public.photos
    add column if not exists source text not null default 'mobile',
    add column if not exists device_id text default null,
    add column if not exists status text not null default 'approved';

create index if not exists photos_session_status_created_idx
    on public.photos (session_id, status, created_at desc);

-- ---------------------------------------------------------
-- 4. RPC Helpers (Desktop Pairing & Plan Entitlements)
-- ---------------------------------------------------------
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
    limit 1;
$$;

grant execute on function public.claim_pairing_session(text) to anon, authenticated;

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
security definer
set search_path = public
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

    select * into sub from public.subscriptions s where s.user_id = uid;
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

grant execute on function public.get_my_entitlements() to anon, authenticated;
