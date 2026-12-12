// Shared helpers for batch scripts (Node 20+). Reads secrets from env only.
export const SB = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
const SECRET = process.env.INGEST_SECRET;
if (!SB || !ANON || !SECRET) throw new Error("missing SUPABASE_URL / SUPABASE_ANON_KEY / INGEST_SECRET env");
const H = { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" };

// strip NULs and lone surrogates that Postgres JSON rejects
const clean = (s) => s.replace(/\\u0000/g, "").replace(/\\ud[89ab][0-9a-f]{2}(?!\\udc|\\udd|\\ude|\\udf)/gi, "").replace(/(?<!\\ud[89ab][0-9a-f]{2})\\ud[c-f][0-9a-f]{2}/gi, "");

export async function rpc(fn, body, tries = 4) {
  for (let i = 0; ; i++) {
    let r;
    try { r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: "POST", headers: H, body: clean(JSON.stringify(body)), signal: AbortSignal.timeout(60000) }); }
    catch (e) { if (i >= tries) throw e; await sleep(2000); continue; }
    const t = await r.text();
    if (r.ok) return t ? JSON.parse(t) : null;
    if (i >= tries) throw new Error(`rpc ${fn} ${r.status}: ${t.slice(0, 300)}`);
    await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
  }
}
export const ingest = (tbl, rows, conflict = null) => rpc("ingest", { secret: SECRET, tbl, rows, conflict });
export const sql = (q) => rpc("dev_exec", { secret: SECRET, q });

export async function select(path) {
  const r = await fetch(`${SB}/rest/v1/${path}`, { headers: H });
  if (!r.ok) throw new Error(`select ${path} ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

// Solana CA extraction (ported from shillscope-data tg_parse/common.py filters)
const B58 = "1-9A-HJ-NP-Za-km-z";
const CA_RE = new RegExp(`(?<![${B58}])([${B58}]{32,44})(?![${B58}])`, "g");
export const SOL_HOSTS = ["dexscreener.com/solana", "pump.fun", "birdeye.so", "gmgn.ai/sol", "photon-sol", "solscan.io",
  "bullx.io", "jup.ag", "raydium.io", "rugcheck.xyz", "axiom.trade", "solana.fm", "moonshot", "geckoterminal.com/solana",
  "dextools.io/app/en/solana", "trojan", "bonkbot", "maestro", "letsbonk.fun", "believe.app"];
export const NOT_CA = new Set(["So11111111111111111111111111111111111111112", "11111111111111111111111111111111",
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "ComputeBudget111111111111111111111111111111",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"]);
export function isProbableCa(s) {
  if (NOT_CA.has(s)) return false;
  if (!/[1-9]/.test(s)) return false;
  if (!(/[A-Z]/.test(s) && /[a-z]/.test(s))) return false;
  if (/(pump|bonk|moon)$/.test(s)) return true;
  if (/[A-Za-z]{20,}/.test(s)) return false;
  return true;
}
export function extractCas(text, hrefs = []) {
  const blobs = [text || ""];
  for (const h of hrefs) { const hl = h.toLowerCase(); if (SOL_HOSTS.some((k) => hl.includes(k)) || hl.includes("solana")) blobs.push(h); }
  const out = [];
  for (const b of blobs) for (const m of b.matchAll(CA_RE)) if (isProbableCa(m[1]) && !out.includes(m[1])) out.push(m[1]);
  return out;
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
