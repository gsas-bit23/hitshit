// Parse Telegram public channel previews (https://t.me/s/<channel>) without a DOM.
// Shared by the Deno edge function and scripts/poll-telegram.mjs (Node).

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
  if (/[A-Za-z]{20,}/.test(s)) return false; // looks like a word / handle
  return true;
}

export function extractCas(text, hrefs = []) {
  const blobs = [text || ""];
  for (const h of hrefs) {
    const hl = h.toLowerCase();
    if (SOL_HOSTS.some((k) => hl.includes(k)) || hl.includes("solana")) blobs.push(h);
  }
  const out = [];
  for (const b of blobs) for (const m of b.matchAll(CA_RE)) if (isProbableCa(m[1]) && !out.includes(m[1])) out.push(m[1]);
  return out;
}

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
export function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(n); } catch { return m; } }
    return ENT[e.toLowerCase()] ?? m;
  });
}

export function parseCount(s) {
  if (!s) return null;
  const m = s.trim().replace(/[ ,]/g, "").match(/^([\d.]+)([KMB]?)/i);
  if (!m) return null;
  return Math.round(parseFloat(m[1]) * ({ "": 1, K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()]));
}

/** Extract the inner HTML of the first element with class `cls`, balancing nested divs. */
function innerByClass(html, cls) {
  const re = new RegExp(`<div[^>]*class="[^"]*\\b${cls}\\b[^"]*"[^>]*>`, "i");
  const m = re.exec(html);
  if (!m) return null;
  let i = m.index + m[0].length, depth = 1;
  const tag = /<\/?div\b[^>]*>/gi;
  tag.lastIndex = i;
  let t;
  while ((t = tag.exec(html))) {
    depth += t[0][1] === "/" ? -1 : 1;
    if (depth === 0) return html.slice(i, t.index);
  }
  return html.slice(i);
}

function htmlToText(h) {
  return decode(h.replace(/<br\s*\/?>/gi, "\n").replace(/<\/a>/gi, " </a>").replace(/<[^>]+>/g, "")).trim();
}

/** Returns { info: {subscribers}, posts: [{id,url,date,text,views,hrefs,cas}] } */
export function parsePage(html, channel) {
  const info = { subscribers: null };
  const sub = html.match(/<span class="counter_value">([^<]+)<\/span>\s*<span class="counter_type">subscribers?<\/span>/i);
  info.subscribers = sub ? parseCount(sub[1]) : null;
  const posts = [];
  const parts = html.split(/<div class="tgme_widget_message_wrap/).slice(1);
  for (const part of parts) {
    const dp = part.match(/data-post="([^"\/]+)\/(\d+)"/);
    if (!dp) continue;
    const id = Number(dp[2]);
    const ch = dp[1];
    const textHtml = innerByClass(part, "tgme_widget_message_text") || "";
    const text = htmlToText(textHtml);
    const hrefs = [...part.matchAll(/href="([^"]+)"/g)].map((m) => decode(m[1])).filter((h) => !h.startsWith(`https://t.me/${ch}/`));
    const date = (part.match(/<time[^>]*datetime="([^"]+)"/) || [])[1] || null;
    const views = parseCount((part.match(/<span class="tgme_widget_message_views">([^<]+)<\/span>/) || [])[1]);
    posts.push({ id, url: `https://t.me/${ch}/${id}`, date, text, views, hrefs, cas: extractCas(text, hrefs) });
  }
  return { info, posts };
}

/** Fetch posts newer than lastId (up to maxPages pages back). */
export async function fetchNewPosts(channel, lastId, maxPages = 3, fetchImpl = fetch) {
  let url = `https://t.me/s/${channel}`;
  const all = new Map();
  let info = { subscribers: null };
  for (let p = 0; p < maxPages; p++) {
    const r = await fetchImpl(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; HitShitBot/1.0)", "accept-language": "en" }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`t.me ${r.status}`);
    const page = parsePage(await r.text(), channel);
    if (p === 0) info = page.info;
    if (!page.posts.length) break;
    for (const x of page.posts) all.set(x.id, x);
    const minId = Math.min(...page.posts.map((x) => x.id));
    if (!lastId || minId <= lastId + 1) break;
    url = `https://t.me/s/${channel}?before=${minId}`;
  }
  const posts = [...all.values()].filter((x) => !lastId || x.id > lastId).sort((a, b) => a.id - b.id);
  return { info, posts };
}

export function shillRows(channel, posts) {
  const rows = [];
  for (const p of posts) {
    if (!p.date) continue;
    for (const ca of p.cas) rows.push({ channel, ca, ts: p.date, post_id: p.id, post_url: p.url, snippet: (p.text || "").slice(0, 280), views: p.views ?? null });
  }
  return rows;
}
