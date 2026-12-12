import { NextResponse } from "next/server";
import { currentWallet } from "@/lib/session";
import { rpc } from "@/lib/db";
import { isCa } from "@/lib/format";

export const dynamic = "force-dynamic";

export type WatchItem = { kind: "kol" | "token"; ref: string; created_at: string };

export async function GET() {
  const w = await currentWallet();
  if (!w) return NextResponse.json({ error: "sign in" }, { status: 401 });
  const items = await rpc<WatchItem[]>("watch_list", { w });
  return NextResponse.json({ wallet: w, items }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const w = await currentWallet();
  if (!w) return NextResponse.json({ error: "sign in" }, { status: 401 });
  const { kind, ref, on } = (await req.json().catch(() => ({}))) as { kind?: string; ref?: string; on?: boolean };
  const valid = (kind === "token" && isCa(ref || "")) || (kind === "kol" && /^[a-z0-9_]{3,40}$/.test(ref || ""));
  if (!valid) return NextResponse.json({ error: "bad item" }, { status: 400 });
  try {
    await rpc("watch_set", { w, k: kind, r: ref, on_: !!on });
  } catch {
    return NextResponse.json({ error: "could not save" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, on: !!on });
}
