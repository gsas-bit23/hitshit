import type { Metadata, Viewport } from "next";
import { Anton, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import WalletBits from "@/components/WalletBits";
import Logo from "@/components/Logo";

const anton = Anton({ variable: "--font-anton", weight: "400", subsets: ["latin"] });
const grotesk = Space_Grotesk({ variable: "--font-grotesk", subsets: ["latin"] });
const jb = JetBrains_Mono({ variable: "--font-jbmono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "HitShit — did the KOL's shill HIT or turn to SHIT?",
  description: "Solana KOL shill impact: real price action after every Telegram call. Data by CoinGecko API.",
};
export const viewport: Viewport = { themeColor: "#0a0a08" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${anton.variable} ${grotesk.variable} ${jb.variable} antialiased`}>
      <body className="grain flex min-h-screen flex-col">
        <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
            <Link href="/" aria-label="HitShit home"><Logo /></Link>
            <nav className="ml-auto flex items-center gap-1 text-sm sm:gap-3">
              <Link href="/leaderboard" className="rounded-md px-2 py-1 hover:bg-panel">Leaderboard</Link>
              <Link href="/docs" className="rounded-md px-2 py-1 hover:bg-panel">Docs</Link>
              <WalletBits />
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
        <footer className="border-t border-line py-5 text-center text-xs text-mute">
          <span className="display text-sm text-fg">HIT</span>🎯 / 💩<span className="display text-sm text-shit">SHIT</span> · Solana · not financial advice ·{" "}
          <a className="underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Data by Coingecko API</a>
        </footer>
      </body>
    </html>
  );
}
