// Batch precompute shill outcomes from CoinGecko onchain OHLCV.
// Per KOL: most recent PER_KOL shills older than 24h. Resumable (skips computed outcomes, caches token pools).
// Usage: node scripts/compute-outcomes.mjs [PER_KOL=40]
import { ingest, sql } from "./lib.mjs";
import { tokenPools, ohlcv } from "./cg.mjs";
import * as cgmod from "./cg.mjs";
import { computeOutcome, pickPool } from "../supabase/functions/_shared/outcome-core.mjs";

const PER_KOL = Number(process.argv[2] || 40);
const BUDGET = Number(process.env.CG_BUDGET || 55000);
const CONC = 4;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const targets = await sql(`
  select s.id, s.channel, s.ca, extract(epoch from s.ts)::bigint tsec
  from (select id, channel, ca, ts, row_number() over (partition by channel order by ts desc) rn
        from public.shills where ts < now() - interval '24 hours') s
  left join public.outcomes o on o.shill_id = s.id
  where s.rn <= ${PER_KOL} and (o.shill_id is null or o.status = 'pending')`);
const cas = [...new Set(targets.map((r) => r.ca))];
const tokRows = cas.length ? await sql(`select ca, pool, status, extra from public.tokens where ca = any(array[${cas.map((c) => `'${c}'`).join(",")}]::text[])`) : [];
const tokCache = new Map(tokRows.map((t) => [t.ca, t]));
const byCa = new Map();
for (const r of targets) { if (!byCa.has(r.ca)) byCa.set(r.ca, []); byCa.get(r.ca).push({ ...r, t: Number(r.tsec) }); }
const queue = [...byCa.entries()].sort((a, b) => b[1].length - a[1].length);
log(`targets ${targets.length} shills, ${queue.length} tokens, ${tokCache.size} cached tokens`);

let outBuf = [], done = 0, stats = {};
async function flush(force = false) {
  if (outBuf.length >= 200 || (force && outBuf.length)) { const b = outBuf; outBuf = []; await ingest("outcomes", b, "shill_id"); }
}
function push(s, o) {
  stats[o.status] = (stats[o.status] || 0) + 1;
  outBuf.push({ shill_id: s.id, ca: s.ca, channel: s.channel, price_at: o.price_at ?? null, ret_1h: o.ret_1h ?? null, ret_24h: o.ret_24h ?? null,
    peak_ret: o.peak_ret ?? null, dump_ret: o.dump_ret ?? null, time_to_peak_min: o.time_to_peak_min ?? null, status: o.status, computed_at: new Date().toISOString() });
}

async function candlesFor(pool, ca, shills) {
  // returns Map shillId -> {candles, interval}
  const res = new Map();
  let rest = [...shills].sort((a, b) => b.t - a.t);
  const now = Math.floor(Date.now() / 1000);
  for (const [tf, agg, iv] of [["minute", 15, 900], ["hour", 1, 3600]]) {
    let n = 0;
    while (rest.length && n < 4) {
      n++;
      const before = Math.min(rest[0].t + 24 * 3600 + iv, now);
      const list = await ohlcv(pool, ca, tf, agg, before >= now - 60 ? null : before);
      if (!list.length) break;
      const oldest = list[list.length - 1][0];
      const full = list.length < 1000;
      const keep = [];
      for (const s of rest) { if (full || oldest <= s.t - iv) res.set(s.id, { candles: list, iv }); else keep.push(s); }
      if (keep.length === rest.length) break;
      rest = keep;
    }
    if (res.size) break; // got minute data; don't mix
  }
  return res;
}

async function doToken(ca, shills) {
  let tok = tokCache.get(ca);
  if (!tok) {
    const tp = await tokenPools(ca);
    const pools = tp?.pools || [];
    const main = pools.length ? pools.reduce((a, b) => (b.reserve > a.reserve ? b : a)).address : null;
    tok = { ca, pool: main, status: pools.length ? "ok" : "no_pool", extra: { pools } };
    await ingest("tokens", [{ ca, pool: main, symbol: tp?.meta?.symbol ?? null, name: tp?.meta?.name ?? null, image_url: tp?.meta?.image_url ?? null,
      status: tok.status, updated_at: new Date().toISOString(), extra: { pools } }], "ca");
  }
  const pools = tok.extra?.pools || [];
  if (!pools.length) { for (const s of shills) push(s, { status: "no_pool" }); return; }
  const byPool = new Map();
  for (const s of shills) { const p = pickPool(pools, s.t); if (!byPool.has(p)) byPool.set(p, []); byPool.get(p).push(s); }
  for (const [pool, ss] of byPool) {
    const m = await candlesFor(pool, ca, ss);
    for (const s of ss) { const c = m.get(s.id); push(s, c ? computeOutcome(c.candles, s.t, c.iv) : { status: "no_data" }); }
  }
}

let idx = 0;
async function worker() {
  while (idx < queue.length) {
    if (cgmod.calls > BUDGET) { log("budget reached"); return; }
    const [ca, shills] = queue[idx++];
    try { await doToken(ca, shills); } catch (e) { log("err", ca, e.message); }
    done++;
    await flush();
    if (done % 100 === 0) log(`tokens ${done}/${queue.length} cg_calls=${cgmod.calls}`, JSON.stringify(stats));
  }
}
await Promise.all(Array.from({ length: CONC }, worker));
await flush(true);
log(`finished tokens ${done}/${queue.length} cg_calls=${cgmod.calls}`, JSON.stringify(stats));
