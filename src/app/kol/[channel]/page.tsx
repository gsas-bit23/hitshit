import Link from "next/link";
import { notFound } from "next/navigation";
import { q } from "@/lib/db";
import { kolByChannel, kolStats, MIN_SCORED } from "@/lib/queries";
import { readAttestation } from "@/lib/attest";
import { ago, num, pct, short, kolName } from "@/lib/format";
import Avatar from "@/components/Avatar";
import CgBadge from "@/components/CgBadge";
import Kpi from "@/components/Kpi";
import Ret from "@/components/Ret";
import Verdict from "@/components/Verdict";
import WatchButton from "@/components/WatchButton";
import type { Outcome, Shill, Token } from "@/lib/types";

export const revalidate = 300;

type Row = Shill & { outcomes: Outcome | null };

export async function generateMetadata({ params }: PageProps<"/kol/[channel]">) {
  const { channel } = await params;
  return { title: `${channel} — HitShit` };
}

export default async function KolPage({ params }: PageProps<"/kol/[channel]">) {
  const { channel: raw } = await params;
  const channel = decodeURIComponent(raw).toLowerCase();
  if (!/^[a-z0-9_]{3,40}$/.test(channel)) notFound();
  const [kol, stats, att] = await Promise.all([kolByChannel(channel), kolStats(channel), readAttestation(channel)]);
  if (!kol) notFound();
  const rows = await q<Row[]>(
    `shills?channel=eq.${channel}&select=id,channel,ca,ts,post_id,post_url,snippet,views,outcomes(*)&order=ts.desc&limit=40`, 300);
  const cas = [...new Set(rows.map((r) => r.ca))];
  const toks = cas.length ? await q<Token[]>(`tokens?select=ca,symbol,image_url&ca=in.(${cas.join(",")})`, 600) : [];
  const tmap = new Map(toks.map((t) => [t.ca, t]));
  const name = kolName(kol);
  const rate = stats?.hit_rate ?? null;
  const enough = (stats?.scored ?? 0) >= MIN_SCORED;
  const tgName = kol.extra?.tg_name || channel;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar src={kol.x_pfp_url} fallback={kol.tg_photo_url} name={name} size={72} />
        <div className="min-w-0">
          <h1 className="display text-4xl">{name}</h1>
          <div className="flex flex-wrap gap-3 text-sm text-mute">
            <a className="hover:text-fg" href={`https://t.me/${tgName}`} target="_blank" rel="noreferrer">t.me/{tgName}</a>
            {kol.x_username && (
              <a className="hover:text-fg" href={`https://x.com/${kol.x_username}`} target="_blank" rel="noreferrer">@{kol.x_username}</a>
            )}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <WatchButton kind="kol" refId={channel} />
          <CgBadge />
        </div>
      </div>

      <div className={`card flex flex-wrap items-center gap-6 p-5 ${!enough ? "" : rate! >= 0.5 ? "border-hit/40" : "border-shit/50"}`}>
        <div>
          <div className="text-[11px] uppercase tracking-wide text-mute">Hit rate</div>
          <div className={`display text-7xl leading-none ${!enough ? "text-mute" : rate! >= 0.5 ? "text-hit" : "text-shit"}`}>
            {rate == null ? "—" : `${Math.round(rate * 100)}%`}
          </div>
        </div>
        <div className="display text-5xl">{!enough ? "🤷" : rate! >= 0.5 ? "🎯" : "💩"}</div>
        <div className="text-sm text-mute">
          {stats?.hits ?? 0} hits / {stats?.scored ?? 0} scored shills
          {!enough && <div>Needs {MIN_SCORED}+ scored shills to rank</div>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi k="Avg peak pump" v={pct(stats?.avg_pump)} accent="hit" />
        <Kpi k="Avg worst dump" v={pct(stats?.avg_dump)} accent="shit" />
        <Kpi k="Scored shills" v={String(stats?.scored ?? 0)} />
        <Kpi k="Subscribers" v={num(kol.tg_subscribers)} />
      </div>

      <div className="card flex flex-wrap items-center gap-3 p-4 text-sm">
        <span className="display text-lg">⛓ On-chain score</span>
        {att ? (
          <>
            <span className="num">hit {(att.hit_rate_bps / 100).toFixed(1)}%</span>
            <span className="num">n={att.scored}</span>
            <span className="num">pump {pct(att.avg_pump_bps / 1e4)}</span>
            <span className="num">dump {pct(att.avg_dump_bps / 1e4)}</span>
            <span className="text-mute">{new Date(att.updated_at * 1000).toISOString().slice(0, 10)}</span>
            <a className="ml-auto underline" href={att.explorer} target="_blank" rel="noreferrer">
              {short(att.pda)} · Solana Explorer (devnet) ↗
            </a>
          </>
        ) : (
          <span className="text-mute">Not attested yet (devnet).</span>
        )}
      </div>

      <section>
        <h2 className="display mb-2 text-xl">Recent shills</h2>
        <div className="card divide-y divide-line">
          {rows.length === 0 && <p className="p-3 text-sm text-mute">No CA posts tracked.</p>}
          {rows.map((r) => {
            const t = tmap.get(r.ca);
            return (
              <div key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                {t?.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.image_url} alt="" className="h-6 w-6 rounded-full" />
                ) : (
                  <span className="w-6 text-center">🪙</span>
                )}
                <Link href={`/t/${r.ca}`} className="min-w-0 flex-1 truncate font-bold hover:underline">
                  {t?.symbol ? `$${t.symbol}` : short(r.ca)}
                </Link>
                <span className="hidden w-16 text-right text-xs text-mute sm:block">{ago(r.ts)}</span>
                <span className="hidden w-16 text-right sm:block"><Ret v={r.outcomes?.status === "ok" ? r.outcomes.ret_24h : null} /></span>
                <span className="w-16 text-right"><Ret v={r.outcomes?.status === "ok" ? r.outcomes.peak_ret : null} /></span>
                <span className="w-20 text-right"><Verdict o={r.outcomes} ts={r.ts} /></span>
                <a href={r.post_url} target="_blank" rel="noreferrer" className="text-mute hover:text-fg" aria-label="Telegram post">↗</a>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-mute">Columns: 24h move · peak within 24h · verdict. <Link className="underline" href="/docs">Method</Link></p>
      </section>
    </div>
  );
}
