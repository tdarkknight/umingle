import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 font-bold tracking-tight", className)}>
      <span className="relative grid size-9 place-items-center rounded-xl bg-brand-gradient font-display text-base text-white shadow-[0_0_24px_-4px_rgb(139_92_246_/_0.8)]">
        <span className="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/25" />U
      </span>
      <span className="font-display text-xl">
        U<span className="text-brand-gradient">Mingle</span>
      </span>
    </Link>
  );
}
