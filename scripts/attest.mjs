// Write KOL scores to the HitShit devnet program (one PDA per KOL).
// Usage: ATTEST_KEYPAIR=/path/outside/repo/authority.json node scripts/attest.mjs [init] [N=20]
// Reads scores from the kol_stats view (anon). Never prints key material.
import fs from "node:fs";
import crypto from "node:crypto";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction, sendAndConfirmTransaction } from "@solana/web3.js";

const PROGRAM_ID = new PublicKey(process.env.HITSHIT_PROGRAM_ID || "5sDGHgeLZ8r37ffGj2s7sDAE2MBTbM56mkfphskM9gM8");
const RPC = process.env.SOLANA_RPC || "https://api.devnet.solana.com";
if (!RPC.includes("devnet")) throw new Error("devnet only");
const kpPath = process.env.ATTEST_KEYPAIR;
if (!kpPath) throw new Error("set ATTEST_KEYPAIR");
const authority = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(kpPath, "utf8"))));
const conn = new Connection(RPC, "confirmed");
const args = process.argv.slice(2);
const N = Number(args.find((a) => /^\d+$/.test(a)) || 20);

const disc = (name) => crypto.createHash("sha256").update(`global:${name}`).digest().subarray(0, 8);
const [config] = PublicKey.findProgramAddressSync([Buffer.from("config")], PROGRAM_ID);
const kolPda = (ch) => PublicKey.findProgramAddressSync([Buffer.from("kol"), Buffer.from(ch)], PROGRAM_ID)[0];

async function send(ix) {
  return sendAndConfirmTransaction(conn, new Transaction().add(ix), [authority], { commitment: "confirmed" });
}

if (args.includes("init") && !(await conn.getAccountInfo(config))) {
  const sig = await send(new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: config, isSigner: false, isWritable: true },
      { pubkey: authority.publicKey, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: disc("init_config"),
  }));
  console.log("init_config", sig);
}

const SB = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY;
const r = await fetch(`${SB}/rest/v1/kol_stats?select=channel,scored,hit_rate,avg_pump,avg_dump&scored=gte.5&order=scored.desc&limit=${N}`,
  { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
const rows = await r.json();
const clampI32 = (x) => Math.max(-2147483648, Math.min(2147483647, Math.round(x)));
const out = [];
for (const s of rows) {
  const ch = Buffer.from(s.channel);
  const data = Buffer.alloc(8 + 4 + ch.length + 2 + 4 + 4 + 4);
  let o = 0;
  disc("upsert_score").copy(data, o); o += 8;
  data.writeUInt32LE(ch.length, o); o += 4;
  ch.copy(data, o); o += ch.length;
  data.writeUInt16LE(Math.round(Number(s.hit_rate) * 10000), o); o += 2;
  data.writeUInt32LE(s.scored, o); o += 4;
  data.writeInt32LE(clampI32(Number(s.avg_pump) * 10000), o); o += 4;
  data.writeInt32LE(clampI32(Number(s.avg_dump) * 10000), o);
  const sig = await send(new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: config, isSigner: false, isWritable: false },
      { pubkey: kolPda(s.channel), isSigner: false, isWritable: true },
      { pubkey: authority.publicKey, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  }));
  out.push({ channel: s.channel, pda: kolPda(s.channel).toBase58(), sig });
  console.log(s.channel, sig);
}
fs.writeFileSync(new URL("../docs/attestations.json", import.meta.url), JSON.stringify({ program: PROGRAM_ID.toBase58(), cluster: "devnet", at: new Date().toISOString(), items: out }, null, 1));
