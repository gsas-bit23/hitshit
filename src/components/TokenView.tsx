"use client";
import { useState } from "react";
import Link from "next/link";
import ShillChart from "./ShillChart";
import Avatar from "./Avatar";
import Ret from "./Ret";
import Verdict from "./Verdict";
import { dur, price } from "@/lib/format";
import type { Candle } from "@/lib/types";
import type { Marker } from "@/lib/token-data";

export default function TokenView({ candles, markers, tfLabel }: { candles: Candle[]; markers: Marker[]; tfLabel: string }) {
  const [sel, setSel] = useState<number | null>(markers.length ? markers[0].id : null);
  const m = markers.find((x) => x.id === sel) || null;
  const o = m?.outcome;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <div className="card relative overflow-hidden p-2">
        <span className="num absolute left-3 top-2 z-10 text-[11px] text-mute">{tfLabel} · USD</span>
        <ShillChart candles={candles} markers={markers} selected={sel} onSelect={setSel} />
      </div>
      <aside className="card p-4">
        {!m ? (
          <p className="text-sm text-mute">No KOL markers in chart range.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Avatar src={m.avatar} fallback={m.fallback} name={m.name} size={44} />
              <div className="min-w-0">
                <div className="truncate font-bold">{m.name}</div>
                <div className="text-xs text-mute">{new Date(m.t * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC</div>
              </div>
            </div>
            <Verdict o={o} size="lg" />
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <Stat k="Price at shill"><span className="num">{price(o?.price_at ?? m.price)}</span></Stat>
              <Stat k="Time to peak"><span className="num">{o?.status === "ok" ? dur(o.time_to_peak_min) : "—"}</span></Stat>
              <Stat k="Peak pump"><Ret v={o?.status === "ok" ? o.peak_ret : null} className="text-lg" /></Stat>
              <Stat k="Worst dump"><Ret v={o?.status === "ok" ? o.dump_ret : null} className="text-lg" /></Stat>
              <Stat k="1h"><Ret v={o?.ret_1h} /></Stat>
              <Stat k="24h"><Ret v={o?.ret_24h} /></Stat>
            </dl>
            <p className="line-clamp-5 whitespace-pre-line text-xs text-mute">{m.snippet}</p>
            <div className="flex flex-wrap gap-2 text-sm">
              <a href={m.post_url} target="_blank" rel="noreferrer" className="chip px-3 py-1 hover:border-fg">Telegram post ↗</a>
              <Link href={`/kol/${m.channel}`} className="chip px-3 py-1 hover:border-fg">KOL page →</Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

function Stat({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-mute">{k}</dt>
      <dd>{children}</dd>
    </div>
  );
}
