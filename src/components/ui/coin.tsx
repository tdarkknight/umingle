import { Coins } from "lucide-react";
import { cn, formatNumber } from "@/lib/utils";

export function CoinAmount({ amount, className }: { amount: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 font-semibold text-coin tabular-nums", className)}>
      <Coins className="size-4" aria-hidden />
      {formatNumber(amount)}
      <span className="sr-only"> coins</span>
    </span>
  );
}
