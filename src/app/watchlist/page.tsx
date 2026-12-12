import Link from "next/link";
import { currentWallet } from "@/lib/session";
import { q, rpc } from "@/lib/db";
import { kolName, pct, short } from "@/lib/format";
import Avatar from "@/components/Avatar";
import CgBadge from "@/components/CgBadge";
import type { Kol, KolStats, Token } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Watchlist — HitShit" };

type Item = { kind: "kol" | "token"; ref: string };

export default async function Watchlist() {
  const w = await currentWallet();
  if (!w)
    return (
      <div className="py-16 text-center">
        <h1 className="display text-4xl">Watchlist</h1>
        <p className="mt-2 text-mute">Sign in with a Solana wallet to save KOLs and tokens.</p>
      </div>
    );
  const items = await rpc<Item[]>("watch_list", { w }).catch(() => [] as Item[]);
  const kolRefs = items.filter((i) => i.kind === "kol").map((i) => i.ref);
  const tokRefs = items.filter((i) => i.kind === "token").map((i) => i.ref);
  const [kols, stats, toks] = await Promise.all([
    kolRefs.length ? q<Kol[]>(`kols?select=channel,x_display_name,x_pfp_url,tg_title,tg_photo_url&channel=in.(${kolRefs.join(",")})`, 0) : [],
    kolRefs.length ? q<KolStats[]>(`kol_stats?select=*&channel=in.(${kolRefs.join(",")})`, 0) : [],
    tokRefs.length ? q<Token[]>(`tokens?select=ca,symbol,name,image_url&ca=in.(${tokRefs.join(",")})`, 0) : [],
  ]);
  const smap = new Map(stats.map((s) => [s.channel, s]));
  const tmap = new Map(toks.map((t) => [t.ca, t]));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <h1 className="display text-5xl">Watchlist</h1>
        <span className="num text-sm text-mute">{short(w)}</span>
        <div className="ml-auto"><CgBadge /></div>
      </div>
      {items.length === 0 && <p className="text-mute">Empty. Hit ☆ Watch on any KOL or token page.</p>}
      {kols.length > 0 && (
        <section>
          <h2 className="display mb-2 text-xl">KOLs</h2>
          <div className="card divide-y divide-line">
            {kols.map((k) => {
              const s = smap.get(k.channel);
              return (
                <Link key={k.channel} href={`/kol/${k.channel}`} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-line/40">
                  <Avatar src={k.x_pfp_url} fallback={k.tg_photo_url} name={kolName(k)} size={28} />
                  <span className="flex-1 truncate">{kolName(k)}</span>
                  <span className="num text-xs text-mute">n={s?.scored ?? 0}</span>
                  <span className="display w-14 text-right text-lg">{s?.hit_rate == null ? "—" : `${Math.round(s.hit_rate * 100)}%`}</span>
                  <span className="num w-16 text-right text-xs text-up">{pct(s?.avg_pump)}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
      {tokRefs.length > 0 && (
        <section>
          <h2 className="display mb-2 text-xl">Tokens</h2>
          <div className="flex flex-wrap gap-2">
            {tokRefs.map((ca) => {
              const t = tmap.get(ca);
              return (
                <Link key={ca} href={`/t/${ca}`} className="chip flex items-center gap-2 bg-panel px-3 py-1.5 text-sm hover:border-hit">
                  {t?.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={t.image_url} alt="" className="h-5 w-5 rounded-full" />
                  ) : (
                    <span>🪙</span>
                  )}
                  <span className="font-bold">{t?.symbol ? `$${t.symbol}` : short(ca)}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
