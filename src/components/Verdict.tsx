import { isHit } from "@/lib/outcome-core.mjs";
import type { Outcome } from "@/lib/types";
import { isFresh } from "@/lib/format";

export default function Verdict({ o, size = "sm", ts }: { o: Outcome | null | undefined; size?: "sm" | "lg"; ts?: string }) {
  const cls = size === "lg" ? "px-3 py-1 text-lg" : "px-2 py-0.5 text-xs";
  if (!o || o.status !== "ok") {
    const fresh = isFresh(ts);
    const label = !o ? (fresh ? "<24h" : "unscored") : o.status === "pending" ? "<24h" : o.status.replace("_", " ");
    return <span className={`chip ${cls} text-mute`}>{label}</span>;
  }
  return isHit(o) ? (
    <span className={`display rounded-full bg-hit/15 text-hit ${cls}`}>🎯 Hit</span>
  ) : (
    <span className={`display rounded-full bg-shit/20 text-shit ${cls}`}>💩 Shit</span>
  );
}
