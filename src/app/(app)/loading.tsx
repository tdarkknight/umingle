export default function Loading() {
  return (
    <div className="grid gap-4 md:grid-cols-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-36 animate-pulse rounded-card border border-white/[0.08] bg-surface" />
      ))}
    </div>
  );
}
