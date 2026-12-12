import "server-only";
import { PublicKey, Connection } from "@solana/web3.js";

export const PROGRAM_ID = process.env.NEXT_PUBLIC_HITSHIT_PROGRAM_ID || "";
const RPC = process.env.SOLANA_RPC || process.env.NEXT_PUBLIC_SOLANA_RPC || "https://api.devnet.solana.com";

export type Attestation = {
  pda: string; hit_rate_bps: number; scored: number; avg_pump_bps: number; avg_dump_bps: number; updated_at: number;
  explorer: string;
};

export function kolPda(channel: string) {
  return PublicKey.findProgramAddressSync([Buffer.from("kol"), Buffer.from(channel)], new PublicKey(PROGRAM_ID))[0];
}

/** Reads the KolScore PDA (Anchor account: 8-byte discriminator, authority, channel string, scores, bump). */
export async function readAttestation(channel: string): Promise<Attestation | null> {
  if (!PROGRAM_ID) return null;
  try {
    const pda = kolPda(channel);
    const conn = new Connection(RPC, { commitment: "confirmed", fetch: (u, i) => fetch(u, { ...i, next: { revalidate: 300 } } as RequestInit) });
    const acc = await conn.getAccountInfo(pda);
    if (!acc || !acc.owner.equals(new PublicKey(PROGRAM_ID))) return null;
    const b = Buffer.from(acc.data);
    let o = 8 + 32;
    const len = b.readUInt32LE(o);
    o += 4 + len;
    const hit_rate_bps = b.readUInt16LE(o); o += 2;
    const scored = b.readUInt32LE(o); o += 4;
    const avg_pump_bps = b.readInt32LE(o); o += 4;
    const avg_dump_bps = b.readInt32LE(o); o += 4;
    const updated_at = Number(b.readBigInt64LE(o));
    return {
      pda: pda.toBase58(), hit_rate_bps, scored, avg_pump_bps, avg_dump_bps, updated_at,
      explorer: `https://explorer.solana.com/address/${pda.toBase58()}?cluster=devnet`,
    };
  } catch {
    return null;
  }
}
