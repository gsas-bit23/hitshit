import Link from "next/link";
import { leaderboard, MIN_SCORED, type Ranked } from "@/lib/queries";
import { kolName, pct } from "@/lib/format";
import Avatar from "@/components/Avatar";
import CgBadge from "@/components/CgBadge";

export const revalidate = 600;
const TOP = 50;
export const metadata = { title: "Leaderboard — HitShit" };

export default async function Leaderboard() {
  const all = await leaderboard().catch(() => [] as Ranked[]);
  const hitters = all.filter((r) => (r.hit_rate ?? 0) >= 0.5);
  const shitters = all.filter((r) => (r.hit_rate ?? 0) < 0.5).sort((a, b) => (a.hit_rate ?? 0) - (b.hit_rate ?? 0) || b.scored - a.scored);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <h1 className="display text-5xl">
          Who <span className="text-hit">hits</span> vs who <span className="text-shit">shits</span>
        </h1>
        <div className="ml-auto"><CgBadge /></div>
      </div>
      <p className="text-sm text-mute">
        {all.length} KOLs with {MIN_SCORED}+ scored shills. <Link href="/docs" className="underline">Method</Link>
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Board title="🎯 Hitters" rows={hitters.slice(0, TOP)} total={hitters.length} tone="hit" />
        <Board title="💩 Shitters" rows={shitters.slice(0, TOP)} total={shitters.length} tone="shit" />
      </div>
    </div>
  );
}

function Board({ title, rows, total, tone }: { title: string; rows: Ranked[]; total: number; tone: "hit" | "shit" }) {
  const c = tone === "hit" ? "text-hit" : "text-shit";
  return (
    <section className={`card overflow-hidden ${tone === "hit" ? "border-hit/30" : "border-shit/40"}`}>
      <h2 className={`display flex items-center justify-between px-4 py-3 text-2xl ${c}`}>
        {title} <span className="num text-sm text-mute">{rows.length < total ? `top ${rows.length} of ${total}` : total}</span>
      </h2>
      <div className="grid grid-cols-[1.5rem_1fr_3.5rem_3.5rem_3.5rem] items-center gap-2 border-y border-line px-4 py-1 text-[10px] uppercase tracking-wide text-mute sm:grid-cols-[1.5rem_1fr_4rem_4rem_4rem_3rem]">
        <span>#</span><span>KOL</span><span className="text-right">Hit</span><span className="text-right">Pump</span><span className="text-right">Dump</span>
        <span className="hidden text-right sm:block">n</span>
      </div>
      <ol className="divide-y divide-line">
        {rows.map((r, i) => (
          <li key={r.channel}>
            <Link href={`/kol/${r.channel}`}
              className="grid grid-cols-[1.5rem_1fr_3.5rem_3.5rem_3.5rem] items-center gap-2 px-4 py-2 text-sm hover:bg-line/40 sm:grid-cols-[1.5rem_1fr_4rem_4rem_4rem_3rem]">
              <span className="num text-xs text-mute">{i + 1}</span>
              <span className="flex min-w-0 items-center gap-2">
                <Avatar src={r.kol?.x_pfp_url} fallback={r.kol?.tg_photo_url} name={r.kol ? kolName(r.kol) : r.channel} size={28} />
                <span className="truncate">{r.kol ? kolName(r.kol) : r.channel}</span>
              </span>
              <span className={`display text-right text-xl ${c}`}>{Math.round((r.hit_rate ?? 0) * 100)}%</span>
              <span className="num text-right text-xs text-up">{pct(r.avg_pump)}</span>
              <span className="num text-right text-xs text-down">{pct(r.avg_dump)}</span>
              <span className="num hidden text-right text-xs text-mute sm:block">{r.scored}</span>
            </Link>
          </li>
        ))}
        {rows.length === 0 && <li className="p-4 text-sm text-mute">Nobody here yet.</li>}
      </ol>
    </section>
  );
}
