-- Service-role-only config reader used by the poll-telegram edge function when function secrets aren't set.
-- The CoinGecko key value lives in private.config (k='cg_key'), inserted out-of-band; never committed.
create or replace function public.fn_config() returns jsonb language sql security definer set search_path='' as $$ select jsonb_build_object('cg',(select v from private.config where k='cg_key')) $$;
revoke all on function public.fn_config() from public, anon, authenticated;
grant execute on function public.fn_config() to service_role;
