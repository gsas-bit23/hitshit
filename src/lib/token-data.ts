import "server-only";
import { q, ingest } from "./db";
import { tokenPools, ohlcv } from "./cg";
import { computeOutcome, pickPool } from "./outcome-core.mjs";
import type { Candle, Kol, Outcome, Shill, Token } from "./types";

export type ShillRow = Shill & { kols: Kol | null; outcomes: Outcome | null };
export type Marker = {
  id: number; t: number; ct: number; price: number; channel: string; name: string; avatar: string | null; fallback: string | null;
  snippet: string; post_url: string; outcome: Outcome | null;
};
export type TokenPage = {
  ca: string; token: Token | null; pool: string | null; interval: number; tfLabel: string; candles: Candle[];
  markers: Marker[]; shills: ShillRow[]; error?: string;
};

const TF: { tf: "minute" | "hour" | "day"; agg: number; iv: number; label: string }[] = [
  { tf: "minute", agg: 15, iv: 900, label: "15m" },
  { tf: "hour", agg: 1, iv: 3600, label: "1h" },
  { tf: "hour", agg: 4, iv: 14400, label: "4h" },
  { tf: "day", agg: 1, iv: 86400, label: "1d" },
];
const MAX_PAGES = 3;

export async function getToken(ca: string): Promise<Token | null> {
  const rows = await q<Token[]>(`tokens?ca=eq.${ca}&select=*`, 300);
  let tok = rows[0] || null;
  const stale = tok && !tok.extra?.pools?.length && Date.now() - Date.parse((tok as Token & { updated_at: string }).updated_at || "0") > 6 * 3600e3;
  if (!tok || stale) {
    const tp = await tokenPools(ca);
    const pools = tp?.pools || [];
    const main = pools.length ? pools.reduce((a, b) => (b.reserve > a.reserve ? b : a)).address : null;
    tok = { ca, pool: main, symbol: tp?.meta?.symbol ?? null, name: tp?.meta?.name ?? null, image_url: tp?.meta?.image_url ?? null,
      status: pools.length ? "ok" : "no_pool", extra: { pools } };
    ingest("tokens", [{ ...tok, updated_at: new Date().toISOString() }], "ca").catch(() => {});
  }
  return tok;
}

export async function getTokenPage(ca: string): Promise<TokenPage> {
  const [token, shills] = await Promise.all([
    getToken(ca),
    q<ShillRow[]>(
      `shills?ca=eq.${ca}&select=id,channel,ca,ts,post_id,post_url,snippet,views,kols(channel,x_username,x_display_name,x_pfp_url,tg_title,tg_photo_url),outcomes(*)&order=ts.desc&limit=100`,
      120,
    ),
  ]);
  const base: TokenPage = { ca, token, pool: null, interval: 0, tfLabel: "", candles: [], markers: [], shills };
  const pools = token?.extra?.pools || [];
  if (!pools.length) return base;

  const now = Math.floor(Date.now() / 1000);
  const times = shills.map((s) => Math.floor(Date.parse(s.ts) / 1000));
  // chart the pool most shills map to (handles pre-/post-migration pools)
  const votes = new Map<string, number>();
  for (const t of times) { const p = pickPool(pools, t); if (p) votes.set(p, (votes.get(p) || 0) + 1); }
  const pool = votes.size ? [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0] : token!.pool!;
  base.pool = pool;

  const minT = times.length ? Math.min(...times) : now - 7 * 86400;
  const maxT = times.length ? Math.max(...times) : now;
  const end = Math.min(now, maxT + 7 * 86400);
  const start = minT - 6 * 3600;
  const span = end - start;
  const choice = TF.find((x) => span <= x.iv * 1000 * MAX_PAGES) || TF[TF.length - 1];

  let candles: Candle[] = [];
  let reachedStart = false;
  try {
    let before: number | undefined = end >= now - 300 ? undefined : end;
    for (let i = 0; i < MAX_PAGES; i++) {
      const page = await ohlcv(pool, ca, choice.tf, choice.agg, before);
      candles = candles.concat(page);
      if (page.length < 1000) { reachedStart = true; break; }
      const oldest = page[page.length - 1][0];
      if (oldest <= start) break;
      before = oldest - 1;
    }
  } catch (e) {
    base.error = (e as Error).message;
  }
  candles.sort((a, b) => a[0] - b[0]);
  const seen = new Set<number>();
  candles = candles.filter((c) => (seen.has(c[0]) ? false : (seen.add(c[0]), true)));
  base.candles = candles;
  base.interval = choice.iv;
  base.tfLabel = choice.label;
  if (!candles.length) return base;

  // fill missing outcomes with the same methodology (minute/hour candles only), cache them
  const fresh: Record<string, unknown>[] = [];
  const first = candles[0][0];
  for (const s of shills) {
    if (s.outcomes && s.outcomes.status !== "pending") continue;
    if (choice.iv > 3600) continue;
    const t = Math.floor(Date.parse(s.ts) / 1000);
    if (first > t && !reachedStart) continue;
    const o = computeOutcome(candles, t, choice.iv, now) as Partial<Outcome> & { status: string };
    s.outcomes = { shill_id: s.id, price_at: null, ret_1h: null, ret_24h: null, peak_ret: null, dump_ret: null, time_to_peak_min: null, ...o };
    fresh.push({ ...s.outcomes, ca, channel: s.channel, computed_at: new Date().toISOString() });
  }
  if (fresh.length) ingest("outcomes", fresh, "shill_id").catch(() => {});

  // markers snapped to the candle containing the shill
  const last = candles[candles.length - 1][0] + choice.iv;
  for (const s of shills) {
    const t = Math.floor(Date.parse(s.ts) / 1000);
    if (t < first || t > last) continue;
    let lo = 0, hi = candles.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (candles[mid][0] <= t) lo = mid; else hi = mid - 1; }
    const c = candles[lo];
    const k = s.kols;
    base.markers.push({
      id: s.id, t, ct: c[0], price: c[4], channel: s.channel,
      name: k?.x_display_name || k?.tg_title || s.channel,
      avatar: k?.x_pfp_url || null, fallback: k?.tg_photo_url || null,
      snippet: (s.snippet || "").slice(0, 280), post_url: s.post_url, outcome: s.outcomes,
    });
  }
  return base;
}
