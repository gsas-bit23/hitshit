import Link from "next/link";
import Logo from "@/components/Logo";
import SearchBox from "@/components/SearchBox";
import CgBadge from "@/components/CgBadge";
import Avatar from "@/components/Avatar";
import { demoTokens, leaderboard } from "@/lib/queries";
import { short, kolName } from "@/lib/format";

export const revalidate = 600;

export default async function Home() {
  const [chips, board] = await Promise.all([demoTokens(8).catch(() => []), leaderboard().catch(() => [])]);
  const hitters = board.slice(0, 3);
  const shitters = [...board].sort((a, b) => (a.hit_rate ?? 0) - (b.hit_rate ?? 0) || b.scored - a.scored).slice(0, 3);
  return (
    <div className="space-y-12 py-6 sm:py-12">
      <section className="flex flex-col items-center gap-6 text-center">
        <Logo big />
        <p className="display text-xl text-mute sm:text-2xl">
          The KOL shilled it. Did it <span className="text-hit">hit</span> or turn to <span className="text-shit">shit</span>?
        </p>
        <div className="w-full max-w-2xl">
          <SearchBox />
        </div>
        <CgBadge />
      </section>

      {chips.length > 0 && (
        <section>
          <h2 className="display mb-3 text-center text-sm tracking-widest text-mute">Most shilled</h2>
          <div className="flex flex-wrap justify-center gap-2">
            {chips.map((c) => (
              <Link key={c.ca} href={`/t/${c.ca}`} className="chip flex items-center gap-2 bg-panel px-3 py-1.5 text-sm hover:border-hit">
                {c.token?.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.token.image_url} alt="" className="h-5 w-5 rounded-full" />
                ) : (
                  <span>🪙</span>
                )}
                <span className="font-bold">{c.token?.symbol ? `$${c.token.symbol}` : short(c.ca)}</span>
                <span className="num text-xs text-mute">{c.kols} KOLs</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {board.length > 0 && (
        <section className="grid gap-4 sm:grid-cols-2">
          <Mini title="🎯 Top hitters" rows={hitters} tone="hit" />
          <Mini title="💩 Top shitters" rows={shitters} tone="shit" />
          <div className="text-center sm:col-span-2">
            <Link href="/leaderboard" className="display text-lg underline decoration-hit underline-offset-4">Full leaderboard →</Link>
          </div>
        </section>
      )}
    </div>
  );
}

function Mini({ title, rows, tone }: { title: string; rows: Awaited<ReturnType<typeof leaderboard>>; tone: "hit" | "shit" }) {
  return (
    <div className={`card p-4 ${tone === "hit" ? "border-hit/30" : "border-shit/40"}`}>
      <h3 className={`display mb-3 text-2xl ${tone === "hit" ? "text-hit" : "text-shit"}`}>{title}</h3>
      <ol className="space-y-2">
        {rows.map((r) => (
          <li key={r.channel}>
            <Link href={`/kol/${r.channel}`} className="flex items-center gap-3 hover:opacity-80">
              <Avatar src={r.kol?.x_pfp_url} fallback={r.kol?.tg_photo_url} name={r.kol ? kolName(r.kol) : r.channel} size={32} />
              <span className="min-w-0 flex-1 truncate">{r.kol ? kolName(r.kol) : r.channel}</span>
              <span className={`display text-2xl ${tone === "hit" ? "text-hit" : "text-shit"}`}>{Math.round((r.hit_rate ?? 0) * 100)}%</span>
              <span className="num w-12 text-right text-xs text-mute">n={r.scored}</span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
