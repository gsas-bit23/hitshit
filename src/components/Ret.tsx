import { pct } from "@/lib/format";
export default function Ret({ v, className = "" }: { v: number | null | undefined; className?: string }) {
  const c = v == null ? "text-mute" : v >= 0 ? "text-up" : "text-down";
  return <span className={`num ${c} ${className}`}>{pct(v)}</span>;
}
