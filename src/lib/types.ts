export type Kol = {
  channel: string; x_username: string | null; x_display_name: string | null; x_pfp_url: string | null; x_followers: number | null;
  tg_title: string | null; tg_subscribers: number | null; tg_photo_url: string | null; extra?: { tg_name?: string } | null;
};
export type Outcome = {
  shill_id: number; price_at: number | null; ret_1h: number | null; ret_24h: number | null; peak_ret: number | null;
  dump_ret: number | null; time_to_peak_min: number | null; status: string;
};
export type Shill = {
  id: number; channel: string; ca: string; ts: string; post_id: number; post_url: string; snippet: string | null; views: number | null;
};
export type KolStats = {
  channel: string; scored: number; hits: number; hit_rate: number | null; avg_pump: number | null; avg_dump: number | null;
  avg_24h: number | null; med_pump: number | null; shills_total: number; last_shill: string | null;
};
export type Pool = { address: string; reserve: number; created: string | null; dex?: string; name?: string };
export type Token = {
  ca: string; pool: string | null; symbol: string | null; name: string | null; image_url: string | null; status: string | null;
  extra?: { pools?: Pool[] } | null;
};
export type Candle = [number, number, number, number, number, number];
