import Link from "next/link";
import SearchBox from "@/components/SearchBox";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 py-16 text-center">
      <div className="text-6xl">💩</div>
      <h1 className="display text-4xl">Missed the target</h1>
      <p className="text-mute">Not a valid Solana CA or KOL.</p>
      <SearchBox />
      <Link href="/" className="underline">Home</Link>
    </div>
  );
}
