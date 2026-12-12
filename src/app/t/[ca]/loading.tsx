export default function Loading() {
  return (
    <div className="space-y-4">
      <div className="h-12 w-48 animate-pulse rounded-lg bg-panel" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card h-20 animate-pulse" />
        ))}
      </div>
      <div className="card flex h-[420px] items-center justify-center text-mute">
        <span className="display animate-pulse text-2xl">Loading chart 🎯</span>
      </div>
    </div>
  );
}
