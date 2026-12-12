// CoinGecko Pro onchain helpers for scripts (key from env, never logged).
import { sleep } from "./lib.mjs";
const KEY = process.env.COINGECKO_API_KEY;
const BASE = "https://pro-api.coingecko.com/api/v3/onchain/networks/solana";
let stamps = [];
export let calls = 0;
const RPM = Number(process.env.CG_RPM || 280);
export async function cg(path, tries = 4) {
  for (let i = 0; ; i++) {
    const now = Date.now();
    stamps = stamps.filter((t) => now - t < 60000);
    if (stamps.length >= RPM) { await sleep(60000 - (now - stamps[0]) + 50); continue; }
    stamps.push(Date.now());
    calls++;
    let r;
    try { r = await fetch(BASE + path, { headers: { "x-cg-pro-api-key": KEY, accept: "application/json" }, signal: AbortSignal.timeout(30000) }); }
    catch (e) { if (i >= tries) throw e; await sleep(2000); continue; }
    if (r.status === 404) return null;
    if (r.ok) return r.json();
    if (i >= tries) throw new Error(`cg ${r.status} ${path.split("?")[0]}`);
    await sleep(r.status === 429 ? 15000 : 2000 * (i + 1));
  }
}
export async function tokenPools(ca) {
  const d = await cg(`/tokens/${ca}/pools?page=1&include=base_token,quote_token`);
  if (!d) return null;
  const inc = Object.fromEntries((d.included || []).map((x) => [x.id, x.attributes]));
  const pools = (d.data || []).map((p) => ({
    address: p.attributes.address,
    reserve: Number(p.attributes.reserve_in_usd || 0),
    created: p.attributes.pool_created_at,
    dex: p.relationships?.dex?.data?.id,
    name: p.attributes.name,
  }));
  let meta = null;
  for (const p of d.data || []) {
    for (const rel of ["base_token", "quote_token"]) {
      const a = inc[p.relationships?.[rel]?.data?.id];
      if (a && a.address === ca) { meta = { symbol: a.symbol, name: a.name, image_url: a.image_url && a.image_url !== "missing.png" ? a.image_url : null }; break; }
    }
    if (meta) break;
  }
  return { pools: pools.slice(0, 8), meta };
}
/** OHLCV newest-first page ending before `before`. tf: minute|hour|day */
export async function ohlcv(pool, ca, tf, agg, before) {
  const q = `/pools/${pool}/ohlcv/${tf}?aggregate=${agg}&limit=1000&currency=usd&token=${ca}` + (before ? `&before_timestamp=${before}` : "");
  const d = await cg(q);
  return d?.data?.attributes?.ohlcv_list || [];
}
