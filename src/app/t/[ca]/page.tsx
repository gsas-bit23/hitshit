import Link from "next/link";
import { notFound } from "next/navigation";
import { getTokenPage } from "@/lib/token-data";
import { isCa, short, ago } from "@/lib/format";
import TokenView from "@/components/TokenView";
import CgBadge from "@/components/CgBadge";
import Avatar from "@/components/Avatar";
import Ret from "@/components/Ret";
import Verdict from "@/components/Verdict";
import WatchButton from "@/components/WatchButton";
import Kpi from "@/components/Kpi";
import { isHit } from "@/lib/outcome-core.mjs";

export const revalidate = 300;

export async function generateMetadata({ params }: PageProps<"/t/[ca]">) {
  const { ca } = await params;
  return { title: `${short(ca)} — HitShit` };
}

export default async function TokenPage({ params }: PageProps<"/t/[ca]">) {
  const { ca } = await params;
  if (!isCa(ca)) notFound();
  const d = await getTokenPage(ca);
  const t = d.token;
  const scored = d.shills.filter((s) => s.outcomes?.status === "ok");
  const hits = scored.filter((s) => isHit(s.outcomes)).length;
  const kols = new Set(d.shills.map((s) => s.channel)).size;
  const rate = scored.length ? hits / scored.length : null;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        {t?.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={t.image_url} alt="" className="h-12 w-12 rounded-full" />
        ) : (
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-line text-xl">🪙</span>
        )}
        <div className="min-w-0">
          <h1 className="display text-3xl sm:text-4xl">{t?.symbol ? `$${t.symbol}` : short(ca)}</h1>
          <div className="num truncate text-xs text-mute">
            {t?.name ? `${t.name} · ` : ""}
            {ca}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <WatchButton kind="token" refId={ca} />
          <CgBadge />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi k="KOL shills" v={String(d.shills.length)} />
        <Kpi k="KOLs" v={String(kols)} />
        <Kpi k="Scored" v={String(scored.length)} />
        <Kpi k="Hit rate" v={rate == null ? "—" : `${Math.round(rate * 100)}%`} accent={rate == null ? undefined : rate >= 0.5 ? "hit" : "shit"} />
      </div>

      {d.candles.length ? (
        <TokenView candles={d.candles} markers={d.markers} tfLabel={d.tfLabel} />
      ) : (
        <div className="card flex h-64 flex-col items-center justify-center gap-2 text-center">
          <div className="text-4xl">🕳️</div>
          <div className="display text-2xl">No chart data</div>
          <p className="text-sm text-mute">
            {d.error ? "CoinGecko request failed. Try again shortly." : d.pool ? "CoinGecko has no candles for this pool." : "CoinGecko lists no Solana pool for this token."}
          </p>
        </div>
      )}

      <section>
        <h2 className="display mb-2 text-xl">Shills</h2>
        {d.shills.length === 0 ? (
          <p className="text-sm text-mute">No tracked KOL has posted this CA.</p>
        ) : (
          <div className="card divide-y divide-line">
            {d.shills.map((s) => (
              <div key={s.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <Avatar src={s.kols?.x_pfp_url} fallback={s.kols?.tg_photo_url} name={s.kols?.x_display_name || s.channel} size={28} />
                <Link href={`/kol/${s.channel}`} className="min-w-0 flex-1 truncate hover:underline">
                  {s.kols?.x_display_name || s.kols?.tg_title || s.channel}
                </Link>
                <span className="hidden w-16 text-right text-xs text-mute sm:block">{ago(s.ts)}</span>
                <span className="w-16 text-right">
                  <Ret v={s.outcomes?.status === "ok" ? s.outcomes.peak_ret : null} />
                </span>
                <span className="w-20 text-right">
                  <Verdict o={s.outcomes} ts={s.ts} />
                </span>
                <a href={s.post_url} target="_blank" rel="noreferrer" className="text-mute hover:text-fg" aria-label="Telegram post">
                  ↗
                </a>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-mute">
          Peak = best price within 24h after the shill.{" "}
          <Link className="underline" href="/docs">
            Method
          </Link>
        </p>
      </section>
    </div>
  );
}
