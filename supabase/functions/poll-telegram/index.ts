// Supabase Edge Function: poll KOL Telegram public previews for new shills, then score
// shills that just became 24h old using CoinGecko onchain OHLCV.
// Invoked every 5 min by pg_cron + pg_net (see supabase/migrations/0004_cron.sql).
// Env (auto): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY. Secrets (set via `supabase secrets set`):
//   COINGECKO_API_KEY (optional, enables scoring), CRON_SECRET (optional, required header x-cron-secret).
import { fetchNewPosts, shillRows } from "../_shared/tg-parse.mjs";
import { computeOutcome, pickPool } from "../_shared/outcome-core.mjs";

const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
let CG = Deno.env.get("COINGECKO_API_KEY");
const CRON_SECRET = Deno.env.get("CRON_SECRET");
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

async function db(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`db ${r.status} ${path.split("?")[0]}: ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

type Kol = { channel: string; last_post_id: number | null; extra: { tg_name?: string } | null };

/** Fallback when function secrets aren't set: read server-side config via service-role-only RPC. */
async function loadCfg() {
  if (CG) return;
  try { const r = await db("rpc/fn_config", { method: "POST", body: "{}" }); CG = r?.cg || undefined; } catch (_e) { /* scoring disabled */ }
}

async function poll(n: number) {
  const kols: Kol[] = await db(`kols?select=channel,last_post_id,extra&order=last_polled_at.asc.nullsfirst&limit=${n}`);
  let shills = 0;
  const log: string[] = [];
  for (const k of kols) {
    try {
      const { info, posts } = await fetchNewPosts(k.extra?.tg_name || k.channel, k.last_post_id || 0);
      const rows = shillRows(k.channel, posts);
      if (rows.length) {
        await db("shills?on_conflict=channel,post_id,ca", {
          method: "POST", body: JSON.stringify(rows), headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        });
      }
      const upd: Record<string, unknown> = { last_polled_at: new Date().toISOString() };
      if (posts.length) {
        upd.last_post_id = Math.max(...posts.map((p: { id: number }) => p.id));
        upd.last_post = posts[posts.length - 1].date;
      }
      if (info.subscribers) upd.tg_subscribers = info.subscribers;
      await db(`kols?channel=eq.${k.channel}`, { method: "PATCH", body: JSON.stringify(upd), headers: { Prefer: "return=minimal" } });
      shills += rows.length;
    } catch (e) {
      log.push(`${k.channel}: ${(e as Error).message}`);
      await db(`kols?channel=eq.${k.channel}`, {
        method: "PATCH", body: JSON.stringify({ last_polled_at: new Date().toISOString() }), headers: { Prefer: "return=minimal" },
      }).catch(() => {});
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return { channels: kols.length, shills, errors: log };
}

async function cg(path: string) {
  const r = await fetch(`https://pro-api.coingecko.com/api/v3/onchain/networks/solana${path}`, { headers: { "x-cg-pro-api-key": CG! } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`cg ${r.status}`);
  return r.json();
}

/** Score up to `limit` unscored shills older than 24h (newest first, max 3 days old). */
async function score(limit: number) {
  if (!CG) return { scored: 0, note: "no COINGECKO_API_KEY" };
  const since = new Date(Date.now() - 3 * 86400e3).toISOString();
  const until = new Date(Date.now() - 24 * 3600e3).toISOString();
  const rows: { id: number; ca: string; channel: string; ts: string; outcomes: unknown }[] = await db(
    `shills?select=id,ca,channel,ts,outcomes(shill_id)&outcomes=is.null&ts=gte.${since}&ts=lte.${until}&order=ts.desc&limit=${limit}`,
  );
  const out: Record<string, unknown>[] = [];
  for (const s of rows) {
    try {
      let [tok] = await db(`tokens?select=ca,extra&ca=eq.${s.ca}`);
      if (!tok) {
        const d = await cg(`/tokens/${s.ca}/pools?page=1`);
        // deno-lint-ignore no-explicit-any
        const pools = (d?.data || []).slice(0, 8).map((p: any) => ({
          address: p.attributes.address, reserve: Number(p.attributes.reserve_in_usd || 0), created: p.attributes.pool_created_at,
        }));
        const main = pools.length ? pools.reduce((a: { reserve: number }, b: { reserve: number }) => (b.reserve > a.reserve ? b : a)).address : null;
        tok = { ca: s.ca, extra: { pools } };
        await db("tokens?on_conflict=ca", {
          method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify([{ ca: s.ca, pool: main, status: pools.length ? "ok" : "no_pool", updated_at: new Date().toISOString(), extra: { pools } }]),
        });
      }
      const t = Math.floor(Date.parse(s.ts) / 1000);
      const pool = pickPool(tok.extra?.pools || [], t);
      let o: Record<string, unknown> = { status: "no_pool" };
      if (pool) {
        const before = Math.min(t + 24 * 3600 + 900, Math.floor(Date.now() / 1000));
        const d = await cg(`/pools/${pool}/ohlcv/minute?aggregate=15&limit=200&currency=usd&token=${s.ca}&before_timestamp=${before}`);
        o = computeOutcome(d?.data?.attributes?.ohlcv_list || [], t, 900);
      }
      out.push({ shill_id: s.id, ca: s.ca, channel: s.channel, computed_at: new Date().toISOString(), price_at: null, ret_1h: null,
        ret_24h: null, peak_ret: null, dump_ret: null, time_to_peak_min: null, ...o });
    } catch (_e) { /* retry next run */ }
  }
  if (out.length) {
    await db("outcomes?on_conflict=shill_id", { method: "POST", body: JSON.stringify(out), headers: { Prefer: "resolution=merge-duplicates,return=minimal" } });
  }
  return { scored: out.length };
}

Deno.serve(async (req) => {
  if (CRON_SECRET && req.headers.get("x-cron-secret") !== CRON_SECRET) return new Response("forbidden", { status: 403 });
  const body = await req.json().catch(() => ({}));
  const n = Math.min(Number(body.n) || 25, 60);
  const started = Date.now();
  await loadCfg();
  const polled = await poll(n);
  const scored = await score(Math.min(Number(body.score) || 20, 50)).catch((e) => ({ error: (e as Error).message }));
  return Response.json({ ok: true, ms: Date.now() - started, polled, scored });
});
