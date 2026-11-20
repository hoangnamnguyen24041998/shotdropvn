-- Add Pro custom auto-end schedule timestamp to public.sessions
alter table public.sessions
  add column if not exists auto_end_at timestamptz default null;

create index if not exists sessions_auto_end_at_active_idx
  on public.sessions (auto_end_at)
  where is_active = true and ended_at is null and auto_end_at is not null;
