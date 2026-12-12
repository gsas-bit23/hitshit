export const HIT_PEAK: number;
export const HIT_FLOOR: number;
export const LATE_SEC: number;
export type CoreOutcome = {
  status: string; price_at?: number; ret_1h?: number; ret_24h?: number; peak_ret?: number; dump_ret?: number; time_to_peak_min?: number;
};
export function isHit(o: { status: string; peak_ret: number | null; ret_24h: number | null } | null | undefined): boolean;
export function computeOutcome(candles: number[][], tSec: number, intervalSec: number, nowSec?: number): CoreOutcome;
export function pickPool(pools: { address: string; reserve: number; created: string | null }[], tSec: number): string | null;
