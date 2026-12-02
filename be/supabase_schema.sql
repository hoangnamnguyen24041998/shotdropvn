-- =========================================================
-- ShotDropVN — Supabase Schema (MVP + Realtime Enabled)
-- Run this script in the Supabase SQL Editor.
-- It is idempotent: safe to run multiple times.
-- =========================================================

-- gen_random_uuid() lives in pgcrypto (enabled by default on Supabase)
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------

-- A session = one event/shoot. Guests reach it via
-- https://shotdrop.vn/s/[qr_code_hash]
create table if not exists public.sessions (
    id            uuid primary key default gen_random_uuid(),
    event_name    text not null check (char_length(event_name) between 1 and 200),
    qr_code_hash  text not null unique,
    created_at    timestamptz not null default now()
);

-- Photos uploaded by the photographer into a session.
create table if not exists public.photos (
    id          uuid primary key default gen_random_uuid(),
    session_id  uuid not null references public.sessions (id) on delete cascade,
    image_url   text not null,
    created_at  timestamptz not null default now()
);

-- Indexes: the guest page fetches photos by session, newest first.
create index if not exists photos_session_id_created_at_idx
    on public.photos (session_id, created_at desc);

-- ---------------------------------------------------------
-- 2. Enable Supabase Realtime (postgres_changes)
-- ---------------------------------------------------------
alter table public.sessions replica identity full;
alter table public.photos   replica identity full;

do $$
begin
    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'sessions'
    ) then
        alter publication supabase_realtime add table public.sessions;
    end if;

    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'photos'
    ) then
        alter publication supabase_realtime add table public.photos;
    end if;
end $$;

-- ---------------------------------------------------------
-- 3. Row Level Security — tables
-- (Allows anon + authenticated so the MVP mobile app works
-- immediately with EXPO_PUBLIC_SUPABASE_ANON_KEY without Login)
-- ---------------------------------------------------------
alter table public.sessions enable row level security;
alter table public.photos   enable row level security;

-- sessions: public read
drop policy if exists "sessions_select_public" on public.sessions;
create policy "sessions_select_public"
    on public.sessions for select
    to anon, authenticated
    using (true);

-- sessions: insert (anon + authenticated for frictionless MVP)
drop policy if exists "sessions_insert_authenticated" on public.sessions;
drop policy if exists "sessions_insert_public" on public.sessions;
create policy "sessions_insert_public"
    on public.sessions for insert
    to anon, authenticated
    with check (true);

-- sessions: update
drop policy if exists "sessions_update_authenticated" on public.sessions;
drop policy if exists "sessions_update_public" on public.sessions;
create policy "sessions_update_public"
    on public.sessions for update
    to anon, authenticated
    using (true)
    with check (true);

-- photos: public read
drop policy if exists "photos_select_public" on public.photos;
create policy "photos_select_public"
    on public.photos for select
    to anon, authenticated
    using (true);

-- photos: insert (anon + authenticated for frictionless MVP)
drop policy if exists "photos_insert_authenticated" on public.photos;
drop policy if exists "photos_insert_public" on public.photos;
create policy "photos_insert_public"
    on public.photos for insert
    to anon, authenticated
    with check (true);

-- photos: update
drop policy if exists "photos_update_authenticated" on public.photos;
drop policy if exists "photos_update_public" on public.photos;
create policy "photos_update_public"
    on public.photos for update
    to anon, authenticated
    using (true)
    with check (true);

-- ---------------------------------------------------------
-- 4. Storage bucket
-- ---------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'shotdrop_photos',
    'shotdrop_photos',
    true,
    20971520, -- 20 MB per file
    array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
    set public             = excluded.public,
        file_size_limit    = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------
-- 5. Row Level Security — storage.objects (bucket scoped)
-- ---------------------------------------------------------

-- Public read of objects in the bucket
drop policy if exists "shotdrop_photos_select_public" on storage.objects;
create policy "shotdrop_photos_select_public"
    on storage.objects for select
    to anon, authenticated
    using (bucket_id = 'shotdrop_photos');

-- Upload (anon + authenticated for frictionless MVP)
drop policy if exists "shotdrop_photos_insert_authenticated" on storage.objects;
drop policy if exists "shotdrop_photos_insert_public" on storage.objects;
create policy "shotdrop_photos_insert_public"
    on storage.objects for insert
    to anon, authenticated
    with check (bucket_id = 'shotdrop_photos');

-- Update (overwrite / upsert)
drop policy if exists "shotdrop_photos_update_authenticated" on storage.objects;
drop policy if exists "shotdrop_photos_update_public" on storage.objects;
create policy "shotdrop_photos_update_public"
    on storage.objects for update
    to anon, authenticated
    using (bucket_id = 'shotdrop_photos')
    with check (bucket_id = 'shotdrop_photos');


-- ---------------------------------------------------------
-- 6. Team Session Collaboration (Multi-Photographer QR Join)
-- ---------------------------------------------------------
create schema if not exists private;

alter table public.photos
    add column if not exists uploaded_by uuid references auth.users(id) on delete set null default auth.uid();

alter table public.photos
    add column if not exists thumb_url text,
    add column if not exists thumb_storage_path text;

create index if not exists photos_uploaded_by_idx
    on public.photos (uploaded_by);

create table if not exists public.session_members (
    session_id   uuid not null references public.sessions(id) on delete cascade,
    user_id      uuid not null references auth.users(id) on delete cascade,
    role         text not null default 'collaborator' check (role in ('owner', 'collaborator')),
    display_name text,
    is_active    boolean not null default true,
    joined_at    timestamptz not null default now(),
    left_at      timestamptz,
    primary key (session_id, user_id)
);

create index if not exists session_members_user_id_active_idx
    on public.session_members (user_id)
    where is_active = true;

alter table public.session_members replica identity full;
alter table public.session_members enable row level security;
grant select, insert, update on public.session_members to authenticated;

-- ---------------------------------------------------------
-- 7. Phase 2: Studio Branding, Watermark, Salted PIN & Analytics
-- ---------------------------------------------------------
alter table public.sessions
    add column if not exists pin_required boolean not null default false,
    add column if not exists brand_name text,
    add column if not exists brand_contact text,
    add column if not exists watermark_enabled boolean not null default false,
    add column if not exists watermark_text text,
    add column if not exists watermark_position text not null default 'bottom-right',
    add column if not exists view_count bigint not null default 0,
    add column if not exists download_count bigint not null default 0;

alter table public.sessions
    alter column watermark_enabled set default false;

alter table public.photos
    add column if not exists download_count integer not null default 0;

create index if not exists photos_session_downloads_idx
    on public.photos (session_id, download_count desc, created_at desc);

create table if not exists private.session_pins (
    session_id uuid primary key references public.sessions(id) on delete cascade,
    pin_hash   text not null,
    updated_at timestamptz not null default now()
);

revoke all on table private.session_pins from public, anon, authenticated;

-- ---------------------------------------------------------
-- 8. Phase 3: Event Frames, Guest Hearts, Wishes & Live Wall
-- ---------------------------------------------------------
alter table public.sessions
    add column if not exists event_frame_enabled boolean not null default false,
    add column if not exists event_frame_preset text not null default 'none',
    add column if not exists event_frame_url text,
    add column if not exists live_wall_enabled boolean not null default true,
    add column if not exists live_wall_show_wishes boolean not null default true,
    add column if not exists live_wall_show_qr boolean not null default true;

alter table public.photos
    add column if not exists heart_count integer not null default 0,
    add column if not exists retouch_requested boolean not null default false,
    add column if not exists retouch_status text not null default 'none';

create table if not exists public.photo_wishes (
    id          uuid primary key default gen_random_uuid(),
    session_id  uuid not null references public.sessions(id) on delete cascade,
    photo_id    uuid references public.photos(id) on delete cascade,
    guest_name  text not null check (char_length(trim(guest_name)) between 1 and 60),
    message     text not null check (char_length(trim(message)) between 1 and 180),
    status      text not null default 'approved' check (status in ('approved', 'hidden')),
    created_at  timestamptz not null default now()
);

create index if not exists photo_wishes_session_created_idx
    on public.photo_wishes (session_id, created_at desc);

alter table public.photo_wishes replica identity full;
alter table public.photo_wishes enable row level security;
