export default function CgBadge({ className = "" }: { className?: string }) {
  return (
    <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer"
      className={`chip inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-mute hover:text-fg ${className}`}>
      <span className="inline-block h-2 w-2 rounded-full bg-[#8dc63f]" /> Data by Coingecko API
    </a>
  );
}
