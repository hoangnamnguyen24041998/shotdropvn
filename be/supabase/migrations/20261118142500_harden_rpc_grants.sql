-- =========================================================
-- ShotDropVN — Harden SECURITY DEFINER function execute privileges
-- Restrict trigger & self-service profile RPCs so anon cannot invoke them.
-- =========================================================

revoke all on function public.handle_new_shotdrop_user() from public, anon, authenticated;

revoke all on function public.get_my_profile() from public, anon;
grant execute on function public.get_my_profile() to authenticated;

revoke all on function public.update_my_profile(text, text, text, text) from public, anon;
grant execute on function public.update_my_profile(text, text, text, text) to authenticated;
