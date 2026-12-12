// Node equivalent of supabase/functions/poll-telegram (same parser), writes via rpc ingest.
// Usage: node scripts/poll-telegram.mjs [N=25] [--dry]
import { ingest, select } from "./lib.mjs";
import { fetchNewPosts, shillRows } from "../supabase/functions/_shared/tg-parse.mjs";

const N = Number(process.argv.find((a) => /^\d+$/.test(a)) || 25);
const DRY = process.argv.includes("--dry");
const kols = await select(`kols?select=channel,last_post_id,extra&order=last_polled_at.asc.nullsfirst&limit=${N}`);
let total = 0;
for (const k of kols) {
  const name = k.extra?.tg_name || k.channel;
  try {
    const { info, posts } = await fetchNewPosts(name, k.last_post_id || 0);
    const rows = shillRows(k.channel, posts);
    const maxId = posts.length ? Math.max(...posts.map((p) => p.id)) : k.last_post_id;
    if (!DRY) {
      if (rows.length) await ingest("shills", rows, "channel,post_id,ca");
      const upd = { channel: k.channel, last_post_id: maxId ?? null, last_polled_at: new Date().toISOString() };
      if (info.subscribers) upd.tg_subscribers = info.subscribers;
      if (posts.length) upd.last_post = posts[posts.length - 1].date;
      await ingest("kols", [upd], "channel");
    }
    total += rows.length;
    console.log(`${k.channel}: ${posts.length} new posts, ${rows.length} shills (last ${k.last_post_id} -> ${maxId})`);
  } catch (e) {
    console.log(`${k.channel}: error ${e.message}`);
  }
  await new Promise((r) => setTimeout(r, 400));
}
console.log(`done: ${total} shills from ${kols.length} channels${DRY ? " (dry run)" : ""}`);
