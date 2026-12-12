-- Wallet-keyed watchlist. No anon access; the Next.js server route calls these RPCs with the ingest secret
-- after verifying the wallet session cookie.
create table if not exists public.watchlist (
  wallet text not null,
  kind text not null check (kind in ('kol', 'token')),
  ref text not null,
  created_at timestamptz not null default now(),
  primary key (wallet, kind, ref)
);
alter table public.watchlist enable row level security;
revoke all on public.watchlist from anon, authenticated;

create or replace function public.watch_list(secret text, w text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check(secret);
  return coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'ref', ref, 'created_at', created_at) order by created_at desc)
                   from public.watchlist where wallet = w), '[]'::jsonb);
end $$;

create or replace function public.watch_set(secret text, w text, k text, r text, on_ boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check(secret);
  if on_ then
    if (select count(*) from public.watchlist where wallet = w) >= 200 then raise exception 'watchlist full'; end if;
    insert into public.watchlist (wallet, kind, ref) values (w, k, r) on conflict do nothing;
  else
    delete from public.watchlist where wallet = w and kind = k and ref = r;
  end if;
  return on_;
end $$;
grant execute on function public.watch_list(text, text), public.watch_set(text, text, text, text, boolean) to anon;
