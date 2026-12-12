export const pct = (x: number | null | undefined, d = 0) => {
  if (x == null || !isFinite(x)) return "—";
  const v = x * 100;
  const digits = Math.abs(v) < 10 && d === 0 ? 1 : d;
  const s = Math.abs(v) >= 10000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(digits);
  return `${x >= 0 ? "+" : ""}${s}%`;
};

export const num = (x: number | null | undefined) =>
  x == null ? "—" : x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${(x / 1e3).toFixed(1)}K` : String(x);

export function price(x: number | null | undefined) {
  if (x == null) return "—";
  if (x >= 1) return `$${x.toFixed(4)}`;
  const n = Number(x.toPrecision(4));
  return n < 1e-4 ? `$${n.toExponential(3)}` : `$${n}`;
}

export const short = (ca: string) => `${ca.slice(0, 4)}…${ca.slice(-4)}`;
export const isCa = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);

export function ago(iso: string | null) {
  if (!iso) return "—";
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export function dur(min: number | null | undefined) {
  if (min == null) return "—";
  if (min < 60) return `${min}m`;
  return `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ""}`;
}

export const kolName = (k: { x_display_name?: string | null; tg_title?: string | null; channel: string }) =>
  k.x_display_name || k.tg_title || k.channel;

export const isFresh = (iso?: string) => (iso ? Date.now() - Date.parse(iso) < 24 * 3600e3 : false);
