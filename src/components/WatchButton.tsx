"use client";
import { useEffect, useState } from "react";
import { useMe } from "@/lib/auth-client";

let listCache: Promise<{ kind: string; ref: string }[]> | null = null;
function loadList() {
  listCache ??= fetch("/api/watchlist", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { items: [] }))
    .then((d) => d.items || [])
    .catch(() => []);
  return listCache;
}

export default function WatchButton({ kind, refId }: { kind: "kol" | "token"; refId: string }) {
  const me = useMe();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!me) return;
    listCache = null;
    loadList().then((l) => setOn(l.some((x) => x.kind === kind && x.ref === refId)));
  }, [me, kind, refId]);
  if (!me) return null;
  return (
    <button
      disabled={busy || on === null}
      onClick={async () => {
        setBusy(true);
        const next = !on;
        const r = await fetch("/api/watchlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, ref: refId, on: next }) });
        if (r.ok) setOn(next);
        listCache = null;
        setBusy(false);
      }}
      className={`chip px-3 py-1 text-xs ${on ? "border-hit text-hit" : "text-mute hover:text-fg"}`}
    >
      {on ? "★ Watching" : "☆ Watch"}
    </button>
  );
}
