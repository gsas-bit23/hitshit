"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SearchBox({ compact = false }: { compact?: boolean }) {
  const r = useRouter();
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  return (
    <form
      className="w-full"
      onSubmit={(e) => {
        e.preventDefault();
        const m = v.trim().match(/[1-9A-HJ-NP-Za-km-z]{32,44}/);
        if (!m) return setErr("Not a Solana token address");
        r.push(`/t/${m[0]}`);
      }}
    >
      <div className={`flex gap-2 ${compact ? "" : "rounded-2xl border border-line bg-panel p-2"}`}>
        <input
          value={v}
          onChange={(e) => { setV(e.target.value); setErr(""); }}
          placeholder="Paste a Solana token CA…"
          className="num min-w-0 flex-1 rounded-xl bg-bg px-4 py-3 text-sm outline-none ring-hit/40 placeholder:text-mute focus:ring-2"
          spellCheck={false}
          autoComplete="off"
        />
        <button className="display rounded-xl bg-hit px-5 text-lg text-black hover:brightness-110">Check</button>
      </div>
      {err && <p className="mt-2 text-sm text-rekt">{err}</p>}
    </form>
  );
}
