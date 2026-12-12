-- Indexes for app queries
create index if not exists shills_ca_ts_idx on public.shills (ca, ts desc);
create index if not exists shills_channel_ts_idx on public.shills (channel, ts desc);
create index if not exists outcomes_channel_idx on public.outcomes (channel);
create index if not exists outcomes_ca_idx on public.outcomes (ca);

-- HIT rule (keep in sync with src/lib/outcome-core.mjs): peak_ret >= 0.30 within 24h AND ret_24h > -0.50
create materialized view if not exists public.kol_stats as
select k.channel,
       count(o.shill_id) filter (where o.status = 'ok') as scored,
       count(o.shill_id) filter (where o.status = 'ok' and o.peak_ret >= 0.30 and o.ret_24h > -0.50) as hits,
       round((count(o.shill_id) filter (where o.status = 'ok' and o.peak_ret >= 0.30 and o.ret_24h > -0.50))::numeric
             / nullif(count(o.shill_id) filter (where o.status = 'ok'), 0), 4) as hit_rate,
       round(avg(o.peak_ret) filter (where o.status = 'ok')::numeric, 4) as avg_pump,
       round(avg(o.dump_ret) filter (where o.status = 'ok')::numeric, 4) as avg_dump,
       round(avg(o.ret_24h) filter (where o.status = 'ok')::numeric, 4) as avg_24h,
       round((percentile_cont(0.5) within group (order by o.peak_ret) filter (where o.status = 'ok'))::numeric, 4) as med_pump,
       (select count(*) from public.shills s where s.channel = k.channel) as shills_total,
       (select max(ts) from public.shills s where s.channel = k.channel) as last_shill
from public.kols k
left join public.outcomes o on o.channel = k.channel
group by k.channel;
create unique index if not exists kol_stats_pk on public.kol_stats (channel);

create materialized view if not exists public.token_stats as
select s.ca,
       count(*) as shills,
       count(distinct s.channel) as kols,
       count(o.shill_id) filter (where o.status = 'ok') as scored,
       max(s.ts) as last_shill,
       min(s.ts) as first_shill
from public.shills s
left join public.outcomes o on o.shill_id = s.id
group by s.ca;
create unique index if not exists token_stats_pk on public.token_stats (ca);
create index if not exists token_stats_kols_idx on public.token_stats (kols desc);

grant select on public.kol_stats, public.token_stats to anon, authenticated;

create or replace function public.refresh_stats() returns void
language plpgsql security definer set search_path = '' as $$
begin
  refresh materialized view public.kol_stats;
  refresh materialized view public.token_stats;
end $$;
revoke all on function public.refresh_stats() from public, anon, authenticated;
grant execute on function public.refresh_stats() to service_role;
