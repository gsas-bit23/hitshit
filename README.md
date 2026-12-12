# HitShit 🎯💩

**Did the KOL's shill HIT or turn to SHIT?** HitShit checks what really happened to a Solana memecoin's price after crypto KOLs
posted its contract address in their Telegram channels. It uses real onchain candles from the **CoinGecko API**, and KOL scores are attested on
**Solana devnet**.

Superteam *Long Tail* hackathon entry, Analytics track.

![token page](docs/screenshots/token.png)

## What it does

- **Token page `/t/[ca]`**: paste any Solana CA and get a live price chart (TradingView lightweight-charts) with each KOL's avatar
  placed at the moment they shilled it (up to 100 shills per token).
  - Hover an avatar to see the KOL, a snippet of the post, and the move 1h and 24h after the shill.
  - Click an avatar to see price at shill, peak pump, worst dump, time to peak, the verdict, and links to the Telegram post and KOL page.
- **KOL page `/kol/[channel]`**: hit rate, average peak pump, average worst dump, scored shills, subscribers, recent shills with outcomes,
  and the KOL's **on-chain score** read live from the devnet program, with a Solana Explorer link.
- **Leaderboard `/leaderboard`**: who HITS vs who SHITS (KOLs with 5+ scored shills).
- **Wallet sign-in**: sign a message with any Solana wallet (no transaction). Signed-in users get a **watchlist** of KOLs and tokens.
- **Background polling** of KOL Telegram channels for new shills every ~5 min (Supabase Edge Function + pg_cron), and scoring of shills once they are 24h old.
- **`/docs`**: full methodology, data sources and limits.

## HIT rule (used everywhere)

For a shill at time T, using the token's main liquid pool at that time and 15-minute candles (hourly if 15-minute ones aren't available):

- `price_at`: close of the candle containing T, or the first candle after T. If that candle starts more than 2h after T, the status is `late_data` (not scored).
- `peak_ret` / `dump_ret`: highest high / lowest low in the 24h after the shill, compared with `price_at`. `ret_1h` / `ret_24h` are the closes at T+1h / T+24h.
- **HIT = `peak_ret ≥ +30%` within 24h AND `ret_24h > −50%`.** Everything else that was scored is SHIT.

Single source of truth: [`supabase/functions/_shared/outcome-core.mjs`](supabase/functions/_shared/outcome-core.mjs). The Next.js app,
the batch script and the Edge Function all import it.

## How the CoinGecko API is used

All calls are server-side with the Pro key (`x-cg-pro-api-key`). The key never reaches the browser.

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/networks/solana/tokens/{ca}/pools?include=base_token,quote_token` | find the token's pools (liquidity, creation time) plus name, symbol and logo |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/{minute\|hour\|day}?aggregate=&before_timestamp=&limit=1000&currency=usd&token={ca}` | USD candles for the chart and for scoring outcomes (`token={ca}` makes it correct even when the token is the quote side) |

- **Chart:** fetched live when the page renders. The app picks 15m, 1h, 4h or 1d candles so the shill window fits in at most 3 pages of 1000 candles. The latest page is cached for 5 min and older pages for 24h (Next `fetch` revalidate).
- **Batch scoring** (`scripts/compute-outcomes.mjs`): for each KOL, their 80 most recent shills at least 24h old. Shills are grouped by token, so each token needs 1 pools call plus a few OHLCV calls covering all its shill times. It stays under 280 requests/min, can resume after a stop, and caches pools/meta in the `tokens` table and results in `outcomes`.
- **On demand:** opening a token page scores any of its shills that aren't scored yet, from the candles already fetched, and caches the results.
- Pump.fun tokens: for each shill we use the pool with the most liquidity that already existed at the shill time. This handles bonding curve → AMM migrations.
- Every data screen shows **"Data by Coingecko API"** linking to coingecko.com/en/api. If there is no data, the page says **"No chart data"**. Prices are never invented.

## How Solana is used

- **Data:** every token is a Solana SPL mint, and every price comes from Solana DEX pools (Raydium, Meteora, PumpSwap, pump.fun bonding curves…) via CoinGecko onchain.
- **Anchor program (devnet):** [`program/programs/hitshit/src/lib.rs`](program/programs/hitshit/src/lib.rs)
  - Program ID: [`5sDGHgeLZ8r37ffGj2s7sDAE2MBTbM56mkfphskM9gM8`](https://explorer.solana.com/address/5sDGHgeLZ8r37ffGj2s7sDAE2MBTbM56mkfphskM9gM8?cluster=devnet)
  - `init_config`: sets the attestation authority (PDA `["config"]`).
  - `upsert_score(channel, hit_rate_bps, scored, avg_pump_bps, avg_dump_bps)`: authority only (`has_one = authority`); creates or updates PDA `["kol", channel]` and stamps `updated_at` from the on-chain clock.
  - `scripts/attest.mjs` writes the top 20 KOLs (by number of scored shills). The KOL page reads the PDA directly over devnet RPC and links to Explorer. Transaction signatures are in [`docs/attestations.json`](docs/attestations.json).
- **Wallet sign-in:** Solana wallet adapter (Wallet Standard auto-detect) → the server issues an HMAC'd nonce → the wallet signs → the server verifies the ed25519 signature with `tweetnacl` → httpOnly session cookie. The watchlist is stored in Supabase by wallet address through server-only RPCs.

## Architecture

```
Telegram t.me/s/<channel> ──► poll-telegram Edge Function (pg_cron, 5 min) ──► Supabase: kols, shills
                                         └─► scores 24h-old shills ──► outcomes
CoinGecko onchain API ──► Next.js server (fetch cache) ──► /t/[ca] chart + markers ──► outcomes cache
                    └──► scripts/compute-outcomes.mjs (batch) ──► tokens, outcomes ──► kol_stats / token_stats (materialized views)
kol_stats ──► scripts/attest.mjs ──► Anchor program (devnet) ──► KOL page "On-chain score"
```

- `src/app`: pages (`/`, `/t/[ca]`, `/kol/[channel]`, `/leaderboard`, `/watchlist`, `/docs`) and API routes (`/api/auth/*`, `/api/watchlist`).
- `src/lib`: server data access (`db.ts`, `cg.ts`, `token-data.ts`, `queries.ts`, `attest.ts`, `session.ts`).
- `supabase/migrations`: SQL added by this project (indexes, stats views, watchlist + RPCs, cron schedule).
- `supabase/functions/poll-telegram`: the Edge Function. `_shared/` holds the Telegram parser and outcome logic.
- `scripts/`: data import, batch scoring, Node version of the poller, and attestation.
- `program/`: Anchor workspace.

## Setup

```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev
```

Database: the base tables `kols, shills, tokens, outcomes` (anon read-only through RLS; writes only through the `ingest(secret, …)` RPC)
already exist in the Supabase project. Apply `supabase/migrations/0002_*.sql` and `0003_*.sql` for the stats views and the watchlist.

Data and scoring:

```bash
set -a; . /path/to/secrets.env; set +a     # SUPABASE_URL, SUPABASE_ANON_KEY, INGEST_SECRET, COINGECKO_API_KEY
npm run import-data                         # KOLs + shills from the collected Telegram dataset
npm run compute                             # batch outcomes, 80 most recent shills per KOL (resumable)
psql … -c "select public.refresh_stats()"   # refresh leaderboard views
npm run poll                                # one Node polling pass (same parser as the Edge Function)
```

Edge Function + cron:

```bash
supabase functions deploy poll-telegram --project-ref <ref>
supabase secrets set COINGECKO_API_KEY=… CRON_SECRET=… --project-ref <ref>
# then follow the header of supabase/migrations/0004_cron.sql (Vault secrets) and run it
```

Solana program (devnet):

```bash
cd program && anchor build
solana program deploy target/deploy/hitshit.so --program-id target/deploy/hitshit-keypair.json --url devnet
ATTEST_KEYPAIR=/path/outside/repo/authority.json node scripts/attest.mjs init 20
```

## Screenshots

| Home | Token |
| --- | --- |
| ![home](docs/screenshots/home.png) | ![token](docs/screenshots/token.png) |
| **KOL** | **Leaderboard** |
| ![kol](docs/screenshots/kol.png) | ![leaderboard](docs/screenshots/leaderboard.png) |

## What was built since Dec 1

Honest timeline:

- **Dec 11, 2026:** the KOL data pipeline (finding Telegram channels, verifying X↔Telegram links, collecting public post history and
  extracting CAs) was started in a separate workspace. Its output is the dataset this app imports. That pipeline code is not in this repo.
- **Dec 12, 2026 onward:** everything in this repo. The Next.js app, CoinGecko integration and outcome methodology, batch scoring,
  Supabase views and RPCs, the Telegram poller Edge Function, wallet sign-in and watchlist, and the Anchor program, its devnet deploy and attestations.

## Limits

- Coverage is limited to the tracked channels and the post history collected so far.
- Many old or rugged tokens have no pool or no candles on CoinGecko. They show "no chart data" and are not scored.
- The entry price is a 15-minute candle close, not the exact price at the post's timestamp.
- Analytics only, not financial advice.
