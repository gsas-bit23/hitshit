import "server-only";
import type { Candle, Pool } from "./types";
const BASE = "https://pro-api.coingecko.com/api/v3/onchain/networks/solana";

async function cg<T>(path: string, revalidate: number): Promise<T | null> {
  const r = await fetch(BASE + path, {
    headers: { "x-cg-pro-api-key": process.env.COINGECKO_API_KEY!, accept: "application/json" },
    next: { revalidate },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`coingecko ${r.status}`);
  return r.json() as Promise<T>;
}

type PoolsResp = {
  data?: {
    attributes: { address: string; reserve_in_usd: string; pool_created_at: string; name: string };
    relationships?: Record<string, { data?: { id: string } }>;
  }[];
  included?: { id: string; attributes: { address: string; symbol: string; name: string; image_url: string | null } }[];
};

export async function tokenPools(ca: string) {
  const d = await cg<PoolsResp>(`/tokens/${ca}/pools?page=1&include=base_token,quote_token`, 3600);
  if (!d) return null;
  const inc = new Map((d.included || []).map((x) => [x.id, x.attributes]));
  const pools: Pool[] = (d.data || []).slice(0, 8).map((p) => ({
    address: p.attributes.address,
    reserve: Number(p.attributes.reserve_in_usd || 0),
    created: p.attributes.pool_created_at,
    dex: p.relationships?.dex?.data?.id,
    name: p.attributes.name,
  }));
  let meta: { symbol: string; name: string; image_url: string | null } | null = null;
  for (const p of d.data || []) {
    for (const rel of ["base_token", "quote_token"]) {
      const a = inc.get(p.relationships?.[rel]?.data?.id || "");
      if (a && a.address === ca) {
        meta = { symbol: a.symbol, name: a.name, image_url: a.image_url && a.image_url !== "missing.png" ? a.image_url : null };
        break;
      }
    }
    if (meta) break;
  }
  return { pools, meta };
}

type OhlcvResp = { data?: { attributes?: { ohlcv_list?: Candle[] } } };

export async function ohlcv(pool: string, ca: string, tf: "minute" | "hour" | "day", agg: number, before?: number) {
  const q = `/pools/${pool}/ohlcv/${tf}?aggregate=${agg}&limit=1000&currency=usd&token=${ca}` + (before ? `&before_timestamp=${before}` : "");
  // historical pages never change -> cache a day; the latest page refreshes every 5 min
  const d = await cg<OhlcvResp>(q, before ? 86400 : 300);
  return d?.data?.attributes?.ohlcv_list || [];
}
