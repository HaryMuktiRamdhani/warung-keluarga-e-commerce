export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Memuat halaman"
      className="container-page min-h-[70dvh] pt-28 pb-16"
    >
      <div className="space-y-6 animate-pulse">
        <div className="h-9 w-56 rounded-xl bg-warung-paper-dim dark:bg-white/10" />
        <div className="h-4 w-80 max-w-full rounded-lg bg-warung-paper-dim dark:bg-white/5" />
        <div className="grid grid-cols-2 gap-4 pt-4 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-2xl border border-line bg-surface p-3"
            >
              <div className="aspect-square w-full rounded-xl bg-warung-paper-dim dark:bg-white/5" />
              <div className="mt-3 h-4 w-3/4 rounded bg-warung-paper-dim dark:bg-white/10" />
              <div className="mt-2 h-3.5 w-1/2 rounded bg-warung-paper-dim dark:bg-white/5" />
              <div className="mt-3 h-9 w-full rounded-xl bg-warung-paper-dim dark:bg-white/10" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}