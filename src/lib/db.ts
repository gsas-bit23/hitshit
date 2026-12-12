import "server-only";
const SB = process.env.SUPABASE_URL!;
const ANON = process.env.SUPABASE_ANON_KEY!;

/** Read via PostgREST with the public anon key (RLS read-only). */
export async function q<T = unknown>(path: string, revalidate = 60): Promise<T> {
  const r = await fetch(`${SB}/rest/v1/${path}`, {
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
    next: { revalidate },
  });
  if (!r.ok) throw new Error(`db ${r.status} ${path.split("?")[0]}`);
  return r.json() as Promise<T>;
}

/** Server-only privileged RPC (ingest / watchlist) using INGEST_SECRET. */
export async function rpc<T = unknown>(fn: string, body: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
    body: JSON.stringify({ secret: process.env.INGEST_SECRET, ...body }),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`rpc ${fn} ${r.status}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}

export const ingest = (tbl: string, rows: unknown[], conflict: string | null) => rpc<number>("ingest", { tbl, rows, conflict });
