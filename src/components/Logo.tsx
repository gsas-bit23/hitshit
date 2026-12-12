export default function Logo({ big = false }: { big?: boolean }) {
  return (
    <span className={`display inline-flex items-center gap-1 leading-none ${big ? "text-6xl sm:text-8xl" : "text-2xl"}`}>
      <span className="text-hit">Hit</span>
      <svg viewBox="0 0 32 32" className={big ? "h-14 w-14 sm:h-20 sm:w-20" : "h-6 w-6"} aria-hidden>
        <circle cx="16" cy="16" r="14" fill="none" stroke="var(--hit)" strokeWidth="3" />
        <circle cx="16" cy="16" r="8" fill="none" stroke="var(--shit)" strokeWidth="3" />
        <circle cx="16" cy="16" r="3" fill="var(--fg)" />
      </svg>
      <span className="text-shit">Shit</span>
    </span>
  );
}
