-- A harmless query the scheduled GitHub workflow calls twice a week, so the free Supabase
-- project never sits idle for 7 days (it would be paused and the proposal form would fail).
-- It reads no table and returns nothing but `true`.

create or replace function public.keep_alive()
  returns boolean
  language sql
  stable
  security invoker
  set search_path = ''
as $$ select true $$;

revoke execute on function public.keep_alive() from public;
grant execute on function public.keep_alive() to anon;
