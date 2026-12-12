-- pg_cron + pg_net schedule for the poll-telegram Edge Function (every 5 minutes) and hourly stats refresh.
-- NOT applied automatically. Before running:
--   1) supabase functions deploy poll-telegram --project-ref owapeivteexavmhmhhqh
--   2) supabase secrets set COINGECKO_API_KEY=... CRON_SECRET=<random> --project-ref owapeivteexavmhmhhqh
--   3) store the same values in Vault (run once in the SQL editor, replace the placeholders):
--        select vault.create_secret('<anon or publishable key>', 'hitshit_fn_key');
--        select vault.create_secret('<same CRON_SECRET>', 'hitshit_cron_secret');
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid) from cron.job where jobname in ('hitshit-poll-telegram', 'hitshit-refresh-stats');

select cron.schedule(
  'hitshit-poll-telegram',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://owapeivteexavmhmhhqh.supabase.co/functions/v1/poll-telegram',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'hitshit_fn_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'hitshit_cron_secret')
    ),
    body := '{"n": 25, "score": 20}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

-- leaderboard / token chips are materialized views; refresh them every 30 minutes
select cron.schedule('hitshit-refresh-stats', '*/30 * * * *', $$select public.refresh_stats()$$);
