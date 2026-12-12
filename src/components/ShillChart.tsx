"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart, CandlestickSeries, HistogramSeries, ColorType, CrosshairMode,
  type IChartApi, type ISeriesApi, type UTCTimestamp,
} from "lightweight-charts";
import Avatar from "./Avatar";
import Ret from "./Ret";
import { isHit } from "@/lib/outcome-core.mjs";
import type { Candle } from "@/lib/types";
import type { Marker } from "@/lib/token-data";

const MAX_STACK = 4;
const AV = 26;

function fmtPrice(p: number) {
  if (!isFinite(p)) return "";
  if (p >= 1) return p.toFixed(4);
  if (p === 0) return "0";
  const n = Number(p.toPrecision(4));
  return n < 1e-4 ? n.toExponential(2) : String(n);
}

function ring(m: Marker) {
  if (!m.outcome || m.outcome.status !== "ok") return "var(--mute)";
  return isHit(m.outcome) ? "var(--hit)" : "var(--shit)";
}

type Pos = { key: number; x: number; y: number; items: Marker[] };

export default function ShillChart({ candles, markers, selected, onSelect }:
  { candles: Candle[]; markers: Marker[]; selected: number | null; onSelect: (id: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const [pos, setPos] = useState<Pos[]>([]);
  const [hover, setHover] = useState<{ m: Marker; x: number; y: number; w: number } | null>(null);

  const groups = useMemo(() => {
    const g = new Map<number, Marker[]>();
    for (const m of [...markers].sort((a, b) => a.t - b.t)) {
      if (!g.has(m.ct)) g.set(m.ct, []);
      g.get(m.ct)!.push(m);
    }
    return [...g.entries()];
  }, [markers]);

  useEffect(() => {
    if (!box.current) return;
    const chart = createChart(box.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#8d8a78", fontFamily: "var(--font-jbmono)", attributionLogo: false },
      grid: { vertLines: { color: "#1b1b16" }, horzLines: { color: "#1b1b16" } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "#26261e", scaleMargins: { top: 0.18, bottom: 0.2 } },
      timeScale: { borderColor: "#26261e", timeVisible: true, secondsVisible: false, minBarSpacing: 0.02 },
      localization: { priceFormatter: fmtPrice },
    });
    const s = chart.addSeries(CandlestickSeries, {
      upColor: "#3dff8b", downColor: "#ff4b3e", borderVisible: false, wickUpColor: "#3dff8b", wickDownColor: "#ff4b3e",
      priceFormat: { type: "custom", formatter: fmtPrice, minMove: 1e-12 },
      autoscaleInfoProvider: (orig: () => { priceRange: { minValue: number; maxValue: number } } | null) => {
        const r = orig();
        if (r?.priceRange) r.priceRange.minValue = Math.max(0, r.priceRange.minValue);
        return r;
      },
    });
    s.setData(candles.map((c) => ({ time: c[0] as UTCTimestamp, open: c[1], high: c[2], low: c[3], close: c[4] })));
    const v = chart.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, color: "#2a2a22" });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });
    v.setData(candles.map((c) => ({ time: c[0] as UTCTimestamp, value: c[5], color: c[4] >= c[1] ? "#1d4d33" : "#4d221d" })));
    chart.timeScale().fitContent();
    if (groups.length && candles.length) {
      // focus on the shill window: 12h before the first marker to 48h after the last
      const from = Math.max(candles[0][0], groups[0][0] - 12 * 3600);
      const to = Math.min(candles[candles.length - 1][0], groups[groups.length - 1][0] + 48 * 3600);
      if (to > from) chart.timeScale().setVisibleRange({ from: from as UTCTimestamp, to: to as UTCTimestamp });
    }
    chartRef.current = chart;
    seriesRef.current = s;

    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const ts = chart.timeScale();
        const out: Pos[] = [];
        for (const [ct, items] of groups) {
          const x = ts.timeToCoordinate(ct as UTCTimestamp);
          const y = s.priceToCoordinate(items[0].price);
          if (x == null || y == null) continue;
          out.push({ key: ct, x, y, items });
        }
        setPos(out);
      });
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(update);
    const ro = new ResizeObserver(update);
    ro.observe(box.current);
    const iv = setInterval(update, 400); // keeps markers glued during price-scale autoscale
    update();
    return () => {
      clearInterval(iv);
      ro.disconnect();
      cancelAnimationFrame(raf);
      chart.remove();
    };
  }, [candles, groups]);

  return (
    <div className="relative h-[380px] w-full sm:h-[460px]" onMouseLeave={() => setHover(null)}>
      <div ref={box} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {pos.map((p) => {
          const shown = p.items.slice(0, MAX_STACK);
          const extra = p.items.length - shown.length;
          return (
            <div key={p.key}>
              <div className="absolute w-px bg-fg/25" style={{ left: p.x, top: p.y - 14, height: 14 }} />
              {shown.map((m, i) => (
                <button
                  key={m.id}
                  className="pointer-events-auto absolute rounded-full transition-transform hover:z-20 hover:scale-125"
                  style={{
                    left: p.x - AV / 2, top: p.y - 14 - AV - i * (AV - 6), zIndex: selected === m.id ? 30 : 10 - i,
                    boxShadow: `0 0 0 2px ${ring(m)}${selected === m.id ? ", 0 0 0 5px rgba(242,240,230,.6)" : ""}`,
                  }}
                  onMouseEnter={(e) => {
                    const r = box.current!.getBoundingClientRect();
                    setHover({ m, x: e.clientX - r.left, y: e.clientY - r.top, w: r.width });
                  }}
                  onClick={() => onSelect(m.id)}
                  aria-label={`${m.name} shill`}
                >
                  <Avatar src={m.avatar} fallback={m.fallback} name={m.name} size={AV} />
                </button>
              ))}
              {extra > 0 && (
                <button
                  className="num pointer-events-auto absolute rounded-full bg-fg px-1.5 text-[10px] font-bold text-black"
                  style={{ left: p.x - 12, top: p.y - 14 - AV - MAX_STACK * (AV - 6) - 4 }}
                  onClick={() => onSelect(p.items[MAX_STACK].id)}
                >
                  +{extra}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {hover && (
        <div
          className="card pointer-events-none absolute z-40 w-64 p-3 text-xs shadow-2xl"
          style={{ left: Math.min(Math.max(hover.x - 128, 4), hover.w - 260), top: Math.max(hover.y - 170, 4) }}
        >
          <div className="mb-2 flex items-center gap-2">
            <Avatar src={hover.m.avatar} fallback={hover.m.fallback} name={hover.m.name} size={28} />
            <div className="min-w-0">
              <div className="truncate font-bold text-fg">{hover.m.name}</div>
              <div className="text-mute">{new Date(hover.m.t * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC</div>
            </div>
          </div>
          <p className="mb-2 line-clamp-3 whitespace-pre-line text-mute">{hover.m.snippet || "(no text)"}</p>
          <div className="flex gap-4">
            <span>1h <Ret v={hover.m.outcome?.ret_1h} /></span>
            <span>24h <Ret v={hover.m.outcome?.ret_24h} /></span>
          </div>
        </div>
      )}
    </div>
  );
}
