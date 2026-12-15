import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 font-bold tracking-tight", className)}>
      <span className="grid size-8 place-items-center rounded-lg bg-brand-gradient text-sm text-white shadow-lg shadow-primary/30">U</span>
      <span className="text-lg">
        U<span className="text-brand-gradient">Mingle</span>
      </span>
    </Link>
  );
}
