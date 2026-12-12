// Import KOLs + shills from the read-only shillscope dataset into Supabase via rpc ingest.
// Usage: node scripts/import-data.mjs /workspace/shillscope-data
import fs from "node:fs";
import path from "node:path";
import { ingest, NOT_CA } from "./lib.mjs";

const DIR = process.argv[2] || "/workspace/shillscope-data";
const kols = JSON.parse(fs.readFileSync(path.join(DIR, "kols.json"), "utf8")).filter((k) => k.verified_link && k.tg_channel);
const files = new Map(fs.readdirSync(path.join(DIR, "telegram")).map((f) => [f.toLowerCase().replace(/\.json$/, ""), f]));

const kolRows = [];
const shillRows = [];
const seenCh = new Set();
for (const k of kols) {
  const ch = k.tg_channel.toLowerCase();
  if (seenCh.has(ch)) continue;
  seenCh.add(ch);
  const f = files.get(ch);
  let posts = [], info = {};
  if (f) { const d = JSON.parse(fs.readFileSync(path.join(DIR, "telegram", f), "utf8")); posts = d.posts || []; info = d.info || {}; }
  let maxId = 0;
  for (const p of posts) {
    maxId = Math.max(maxId, p.id || 0);
    if (!p.date || !p.cas?.length) continue;
    const seen = new Set();
    for (const ca of p.cas) {
      if (NOT_CA.has(ca) || seen.has(ca)) continue;
      seen.add(ca);
      shillRows.push({ channel: ch, ca, ts: p.date, post_id: p.id, post_url: p.url, snippet: (p.text || "").slice(0, 280), views: p.views ?? null });
    }
  }
  kolRows.push({
    channel: ch, x_username: k.x_username || null, x_display_name: k.x_display_name || null, x_pfp_url: k.x_pfp_url || null,
    x_followers: k.x_followers ?? null, tg_title: k.tg_title || info.title || null, tg_description: k.tg_description || info.description || null,
    tg_subscribers: k.tg_subscribers ?? info.subscribers ?? null, tg_photo_url: k.tg_photo_url || info.photo_url || null,
    ca_posts_total: k.ca_posts_total ?? null, unique_cas_count: k.unique_cas_count ?? null,
    oldest_post: k.tg_oldest_post_date || null, last_post: k.tg_last_post_date || null, last_post_id: maxId || null,
    extra: { link_evidence_types: k.link_evidence_types || [], tg_name: info.username || k.tg_channel },
  });
}
console.log(`kols ${kolRows.length}, shills ${shillRows.length}`);
for (let i = 0; i < kolRows.length; i += 200) await ingest("kols", kolRows.slice(i, i + 200), "channel");
let n = 0;
for (let i = 0; i < shillRows.length; i += 1000) {
  n += await ingest("shills", shillRows.slice(i, i + 1000), "channel,post_id,ca");
  if ((i / 1000) % 10 === 0) console.log(`shills ${i + 1000}/${shillRows.length} upserted=${n}`);
}
console.log(`done: shills upserted ${n}`);
