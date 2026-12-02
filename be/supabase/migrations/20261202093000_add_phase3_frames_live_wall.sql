-- Phase 3: Event Frames, Photostrip, Interactive LED Live Wall, Guest Hearts & Live Wishes

alter table public.sessions
    add column if not exists event_frame_enabled boolean not null default false,
    add column if not exists event_frame_preset text not null default 'none',
    add column if not exists event_frame_url text,
    add column if not exists live_wall_enabled boolean not null default true,
    add column if not exists live_wall_show_wishes boolean not null default true,
    add column if not exists live_wall_show_qr boolean not null default true;

do $$
begin
    if not exists (
        select 1 from pg_constraint where conname = 'sessions_event_frame_preset_check'
    ) then
        alter table public.sessions
            add constraint sessions_event_frame_preset_check
            check (event_frame_preset in ('none', 'wedding-editorial', 'polaroid-classic', 'party-neon', 'custom'));
    end if;
end $$;

alter table public.photos
    add column if not exists heart_count integer not null default 0,
    add column if not exists retouch_requested boolean not null default false,
    add column if not exists retouch_status text not null default 'none';

do $$
begin
    if not exists (
        select 1 from pg_constraint where conname = 'photos_retouch_status_check'
    ) then
        alter table public.photos
            add constraint photos_retouch_status_check
            check (retouch_status in ('none', 'requested', 'retouched'));
    end if;
end $$;

create index if not exists photos_session_hearts_idx
    on public.photos (session_id, heart_count desc, created_at desc);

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

do $$
begin
    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'photo_wishes'
    ) then
        alter publication supabase_realtime add table public.photo_wishes;
    end if;
end $$;

alter table public.photo_wishes enable row level security;

drop policy if exists "photo_wishes_select_public" on public.photo_wishes;
create policy "photo_wishes_select_public"
    on public.photo_wishes for select
    to anon, authenticated
    using (
        status = 'approved'
        or exists (
            select 1 from public.sessions s
            where s.id = photo_wishes.session_id
              and s.owner_id = (select auth.uid())
        )
    );

drop policy if exists "photo_wishes_insert_public" on public.photo_wishes;
create policy "photo_wishes_insert_public"
    on public.photo_wishes for insert
    to anon, authenticated
    with check (
        exists (
            select 1 from public.sessions s
            where s.id = photo_wishes.session_id
              and s.is_active = true
              and s.ended_at is null
        )
    );

drop policy if exists "photo_wishes_update_owner" on public.photo_wishes;
create policy "photo_wishes_update_owner"
    on public.photo_wishes for update
    to authenticated
    using (
        exists (
            select 1 from public.sessions s
            where s.id = photo_wishes.session_id
              and (s.owner_id is null or s.owner_id = (select auth.uid()))
        )
    )
    with check (
        exists (
            select 1 from public.sessions s
            where s.id = photo_wishes.session_id
              and (s.owner_id is null or s.owner_id = (select auth.uid()))
        )
    );

drop policy if exists "photo_wishes_delete_owner" on public.photo_wishes;
create policy "photo_wishes_delete_owner"
    on public.photo_wishes for delete
    to authenticated
    using (
        exists (
            select 1 from public.sessions s
            where s.id = photo_wishes.session_id
              and (s.owner_id is null or s.owner_id = (select auth.uid()))
        )
    );

create or replace function public.react_to_photo(
    p_session_id uuid,
    p_photo_id uuid,
    p_request_retouch boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_row public.photos%rowtype;
begin
    if p_session_id is null or p_photo_id is null then
        raise exception 'Thiếu thông tin ảnh.';
    end if;

    update public.photos
       set heart_count = heart_count + 1,
           retouch_requested = case when p_request_retouch then true else retouch_requested end,
           retouch_status = case
               when p_request_retouch and retouch_status = 'none' then 'requested'
               else retouch_status
           end
     where id = p_photo_id
       and session_id = p_session_id
    returning * into v_row;

    if not found then
        raise exception 'Không tìm thấy ảnh trong phiên.';
    end if;

    return jsonb_build_object(
        'id', v_row.id,
        'heart_count', v_row.heart_count,
        'retouch_requested', v_row.retouch_requested,
        'retouch_status', v_row.retouch_status
    );
end;
$$;

grant execute on function public.react_to_photo(uuid, uuid, boolean) to anon, authenticated;

create or replace function public.submit_guest_wish(
    p_session_id uuid,
    p_guest_name text,
    p_message text,
    p_photo_id uuid default null
)
returns public.photo_wishes
language plpgsql
security definer
set search_path = public
as $$
declare
    v_name text := left(trim(coalesce(p_guest_name, '')), 60);
    v_msg  text := left(trim(coalesce(p_message, '')), 180);
    v_out  public.photo_wishes%rowtype;
begin
    if v_name = '' or v_msg = '' then
        raise exception 'Vui lòng nhập tên và lời chúc.';
    end if;

    if not exists (
        select 1 from public.sessions s
        where s.id = p_session_id
          and s.is_active = true
          and s.ended_at is null
    ) then
        raise exception 'Phiên chụp đã kết thúc hoặc không tồn tại.';
    end if;

    insert into public.photo_wishes (session_id, photo_id, guest_name, message, status)
    values (p_session_id, p_photo_id, v_name, v_msg, 'approved')
    returning * into v_out;

    return v_out;
end;
$$;

grant execute on function public.submit_guest_wish(uuid, text, text, uuid) to anon, authenticated;

create or replace function public.moderate_guest_wish(
    p_wish_id uuid,
    p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_owner uuid;
    v_caller uuid := auth.uid();
begin
    if p_status not in ('approved', 'hidden') then
        raise exception 'Trạng thái không hợp lệ.';
    end if;

    select s.owner_id
      into v_owner
      from public.photo_wishes w
      join public.sessions s on s.id = w.session_id
     where w.id = p_wish_id;

    if not found then
        raise exception 'Không tìm thấy lời chúc.';
    end if;

    if v_owner is not null and (v_caller is null or v_owner <> v_caller) then
        raise exception 'Chỉ chủ phiên mới được kiểm duyệt lời chúc.';
    end if;

    update public.photo_wishes
       set status = p_status
     where id = p_wish_id;
end;
$$;

revoke execute on function public.moderate_guest_wish(uuid, text) from public, anon;
grant execute on function public.moderate_guest_wish(uuid, text) to authenticated;

create or replace function public.update_session_phase3_settings(
    p_session_id uuid,
    p_event_frame_enabled boolean default null,
    p_event_frame_preset text default null,
    p_event_frame_url text default null,
    p_live_wall_enabled boolean default null,
    p_live_wall_show_wishes boolean default null,
    p_live_wall_show_qr boolean default null
)
returns setof public.sessions
language plpgsql
security definer
set search_path = public
as $$
declare
    v_owner uuid;
    v_caller uuid := auth.uid();
    v_preset text;
    v_frame_url text;
begin
    select s.owner_id
      into v_owner
      from public.sessions s
     where s.id = p_session_id;

    if not found then
        raise exception 'Không tìm thấy phiên chụp.';
    end if;

    if v_owner is not null and (v_caller is null or v_owner <> v_caller) then
        raise exception 'Chỉ chủ phiên mới được thay đổi cài đặt khung ảnh và màn hình LED.';
    end if;

    if p_event_frame_preset is not null then
        v_preset := trim(p_event_frame_preset);
        if v_preset not in ('none', 'wedding-editorial', 'polaroid-classic', 'party-neon', 'custom') then
            raise exception 'Kiểu khung sự kiện không hợp lệ.';
        end if;
    end if;

    if p_event_frame_url is not null then
        v_frame_url := nullif(trim(p_event_frame_url), '');
    end if;

    return query
    update public.sessions
       set event_frame_enabled = coalesce(p_event_frame_enabled, event_frame_enabled),
           event_frame_preset = coalesce(v_preset, event_frame_preset),
           event_frame_url = case when p_event_frame_url is not null then v_frame_url else event_frame_url end,
           live_wall_enabled = coalesce(p_live_wall_enabled, live_wall_enabled),
           live_wall_show_wishes = coalesce(p_live_wall_show_wishes, live_wall_show_wishes),
           live_wall_show_qr = coalesce(p_live_wall_show_qr, live_wall_show_qr)
     where id = p_session_id
    returning *;
end;
$$;

revoke execute on function public.update_session_phase3_settings(uuid, boolean, text, text, boolean, boolean, boolean) from public, anon;
grant execute on function public.update_session_phase3_settings(uuid, boolean, text, text, boolean, boolean, boolean) to authenticated;
