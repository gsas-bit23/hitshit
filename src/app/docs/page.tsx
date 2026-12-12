import Link from "next/link";
import CgBadge from "@/components/CgBadge";
import { MIN_SCORED } from "@/lib/queries";
import { PROGRAM_ID } from "@/lib/attest";

export const metadata = { title: "Docs — HitShit" };

export default function Docs() {
  return (
    <article className="mx-auto max-w-3xl space-y-8 leading-relaxed text-fg/90 [&_h2]:display [&_h2]:mb-2 [&_h2]:mt-2 [&_h2]:text-2xl [&_h2]:text-fg [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-3 [&_code]:num [&_code]:rounded [&_code]:bg-panel [&_code]:px-1 [&_code]:text-sm">
      <header className="space-y-2">
        <h1 className="display text-5xl">How HitShit works</h1>
        <p className="text-mute">
          HitShit checks what really happened to a Solana token&apos;s price after a crypto KOL posted its contract address (CA) in their
          Telegram channel. Every number comes from real onchain trading data. Nothing is estimated or made up.
        </p>
        <CgBadge />
      </header>

      <section>
        <h2>1. Where the shills come from</h2>
        <p>
          We track public Telegram channels run by crypto KOLs whose X (Twitter) account and Telegram channel are confirmed to belong to the
          same person. The link is confirmed when the X bio links the channel, the channel description links the X account, or a tracker
          lists both together. From X we only use the display name, username and profile photo.
        </p>
        <p>
          Posts are read from the public web preview at <code>t.me/s/&lt;channel&gt;</code>, with no login. A post counts as a
          <b> shill</b> when its text or its trading links (DexScreener, pump.fun, GMGN, Birdeye, Jupiter, Axiom, …) contain a Solana
          address that looks like a token mint. We skip SOL, USDC, USDT and system program addresses. If one post lists several CAs,
          each CA counts as a separate shill. The shill time is the post&apos;s timestamp.
        </p>
        <p>
          New posts are picked up by a background job that runs every ~5 minutes (Supabase Edge Function + <code>pg_cron</code>). Each run
          checks the ~25 channels that were polled longest ago.
        </p>
      </section>

      <section>
        <h2>2. Price data (CoinGecko API)</h2>
        <ul>
          <li><code>/onchain/networks/solana/tokens/&#123;ca&#125;/pools</code>: finds the token&apos;s pools, liquidity, launch dates, name, symbol and logo.</li>
          <li><code>/onchain/networks/solana/pools/&#123;pool&#125;/ohlcv/&#123;minute|hour|day&#125;</code> with <code>token=&#123;ca&#125;</code> and <code>currency=usd</code>: USD candles for the token, even when it is the quote side of the pool.</li>
        </ul>
        <p>
          Charts are fetched live on the server and cached (5 minutes for the latest candles, 1 day for older pages). The API key never
          reaches the browser. Token and pool info and computed outcomes are cached in our database, so we don&apos;t call CoinGecko
          again for the same thing.
        </p>
        <p>
          <b>Which pool:</b> for each shill we use the pool with the most liquidity that already existed at the shill time (+1h). This
          handles pump.fun tokens that moved from the bonding curve to an AMM after the shill. The chart shows the pool that most
          shills of that token map to.
        </p>
      </section>

      <section>
        <h2>3. Outcome of a shill</h2>
        <p>For a shill at time <b>T</b>, using 15-minute candles (or hourly candles if 15-minute ones aren&apos;t available):</p>
        <ul>
          <li><b>Price at shill</b>: the close of the candle that contains T. If there is no such candle, we use the first candle after T. If that candle starts more than 2h after T, the shill is marked <code>late_data</code> and not scored.</li>
          <li><b>1h / 24h move</b>: the last close at or before T+1h / T+24h, compared with the price at shill.</li>
          <li><b>Peak pump</b>: the highest high in the 24h after the entry candle, compared with the price at shill. <b>Time to peak</b> is how long after T that candle started.</li>
          <li><b>Worst dump</b>: the lowest low in the same 24h window.</li>
        </ul>
        <p>
          Status values: <code>ok</code> (scored), <code>no_pool</code> (CoinGecko has no Solana pool), <code>no_data</code> (no candles
          around T), <code>late_data</code> (first trade more than 2h after the post) and <code>pending</code> (less than 24h old).
          Only <code>ok</code> shills count toward scores.
        </p>
      </section>

      <section>
        <h2>4. HIT or SHIT</h2>
        <div className="card my-3 grid gap-2 p-4 sm:grid-cols-2">
          <div>
            <div className="display text-3xl text-hit">🎯 Hit</div>
            <p className="text-sm">The price reached <b>+30%</b> or more within 24h <b>and</b> was still above <b>−50%</b> at 24h.</p>
          </div>
          <div>
            <div className="display text-3xl text-shit">💩 Shit</div>
            <p className="text-sm">Every other scored shill: no +30% pump in 24h, or a pump that ended down 50% or more.</p>
          </div>
        </div>
        <p>
          Why this rule: a follower who bought at the post price could have taken a +30% profit at some point that day, and the call
          didn&apos;t turn into a rug by the end of it. It is simple, easy to check on the chart, and the same everywhere in the app.
        </p>
        <p>
          <b>KOL hit rate</b> = hits ÷ scored shills. <b>Avg pump / dump</b> = average peak pump / worst dump over the scored shills. The
          leaderboard only includes KOLs with {MIN_SCORED} or more scored shills. The batch job scores up to each KOL&apos;s 40 most recent
          shills that are at least 24h old. Shills you open on a token page are scored on demand the same way.
        </p>
      </section>

      <section>
        <h2>5. On Solana</h2>
        <p>
          Scores for the top KOLs are written to a small Anchor program on <b>Solana devnet</b>. Each KOL has its own account at
          address <code>PDA(&quot;kol&quot;, channel)</code> storing hit rate (bps), number of scored shills, avg pump and dump (bps) and
          the update time. Only the program&apos;s authority can update an account. Every KOL page reads its account live and links to
          Solana Explorer, so anyone can check the published score.
          {PROGRAM_ID && (
            <>
              {" "}Program:{" "}
              <a className="underline" href={`https://explorer.solana.com/address/${PROGRAM_ID}?cluster=devnet`} target="_blank" rel="noreferrer">
                <code>{PROGRAM_ID}</code>
              </a>
            </>
          )}
        </p>
        <p>
          <b>Wallet sign-in:</b> connect any Solana wallet and sign a short message (no transaction). The server checks the ed25519
          signature with tweetnacl, then sets an httpOnly session cookie. Signed-in wallets can keep a watchlist of KOLs and tokens.
        </p>
      </section>

      <section>
        <h2>6. Limits</h2>
        <ul>
          <li>Coverage is limited to the tracked channels and the post history we collected, which goes back further for some channels than others.</li>
          <li>Many old or rugged memecoins have no pool or no candles on CoinGecko. They show &quot;no chart data&quot; and are not scored.</li>
          <li>The price at shill is a candle close, not the exact price at the post&apos;s second. Fast snipes inside one 15m candle are smoothed out.</li>
          <li>A KOL may repost the same CA many times. Each post is scored on its own.</li>
          <li>Telegram post times are when the post was published, not edited. Deleted posts may be missing.</li>
          <li>Token pages show up to 100 most recent shills.</li>
          <li>This is analytics, not financial advice. Past hit rates say nothing about the next call.</li>
        </ul>
      </section>

      <p className="text-sm text-mute">
        <Link href="/" className="underline">← Back to the charts</Link>
      </p>
    </article>
  );
}
