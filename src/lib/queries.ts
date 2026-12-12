import "server-only";
import { q } from "./db";
import type { Kol, KolStats, Token } from "./types";

export const MIN_SCORED = 5;
const KOL_COLS = "channel,x_username,x_display_name,x_pfp_url,x_followers,tg_title,tg_subscribers,tg_photo_url";

export type TokenChip = { ca: string; shills: number; kols: number; scored: number; token: Token | null };

export async function demoTokens(limit = 8): Promise<TokenChip[]> {
  const ts = await q<Omit<TokenChip, "token">[]>(`token_stats?select=ca,shills,kols,scored&scored=gte.5&order=kols.desc,shills.desc&limit=${limit * 2}`, 600);
  if (!ts.length) return [];
  const toks = await q<Token[]>(`tokens?select=ca,pool,symbol,name,image_url,status&ca=in.(${ts.map((t) => t.ca).join(",")})`, 600);
  const m = new Map(toks.map((t) => [t.ca, t]));
  return ts.filter((t) => m.get(t.ca)?.status === "ok").slice(0, limit).map((t) => ({ ...t, token: m.get(t.ca) || null }));
}

export type Ranked = KolStats & { kol: Kol | null };

export async function leaderboard(): Promise<Ranked[]> {
  const stats = await q<KolStats[]>(`kol_stats?select=*&scored=gte.${MIN_SCORED}&order=hit_rate.desc,scored.desc`, 600);
  if (!stats.length) return [];
  const kols = await q<Kol[]>(`kols?select=${KOL_COLS}&channel=in.(${stats.map((s) => s.channel).join(",")})`, 600);
  const m = new Map(kols.map((k) => [k.channel, k]));
  return stats.map((s) => ({ ...s, kol: m.get(s.channel) || null }));
}

export async function kolByChannel(channel: string) {
  const [k] = await q<(Kol & { tg_description: string | null; last_polled_at: string | null; last_post: string | null })[]>(
    `kols?select=*&channel=eq.${encodeURIComponent(channel)}`, 300);
  return k || null;
}

export async function kolStats(channel: string) {
  const [s] = await q<KolStats[]>(`kol_stats?select=*&channel=eq.${encodeURIComponent(channel)}`, 300);
  return s || null;
}
