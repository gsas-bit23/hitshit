export default function Kpi({ k, v, accent }: { k: string; v: string; accent?: "hit" | "shit" }) {
  return (
    <div className="card p-3">
      <div className="text-[11px] uppercase tracking-wide text-mute">{k}</div>
      <div className={`display text-3xl ${accent === "hit" ? "text-hit" : accent === "shit" ? "text-shit" : ""}`}>{v}</div>
    </div>
  );
}
