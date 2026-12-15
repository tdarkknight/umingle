import { cn } from "@/lib/utils";

/** Accessible progress bar. `value` is 0..1. */
export function Progress({ value, className, label }: { value: number; className?: string; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-white/[0.07]", className)}
    >
      <div className="h-full rounded-full bg-brand-gradient shadow-[0_0_12px_rgb(99_102_241_/_0.7)] transition-[width] duration-700" style={{ width: `${pct}%` }} />
    </div>
  );
}
