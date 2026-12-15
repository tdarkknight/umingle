import { CheckCircle2 } from "lucide-react";
import type { MissionView } from "@/server/progression/missions";
import { Progress } from "@/components/ui/progress";
import { CoinAmount } from "@/components/ui/coin";
import { cn } from "@/lib/utils";

export function MissionList({ missions, compact = false }: { missions: MissionView[]; compact?: boolean }) {
  if (missions.length === 0) return <p className="text-sm text-muted">No missions today.</p>;
  return (
    <ul className={cn("space-y-3", compact && "space-y-2.5")}>
      {missions.map((m) => (
        <li key={m.id} className={cn("rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5 transition-colors", m.isCompleted && "border-success/40 bg-success/5")}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                {m.isCompleted ? <CheckCircle2 className="size-4 text-success" aria-label="Completed" /> : null}
                {m.title}
              </p>
              {!compact ? <p className="text-xs text-muted">{m.description}</p> : null}
            </div>
            <div className="flex shrink-0 items-center gap-2 text-xs">
              <CoinAmount amount={m.rewardCoins} />
              <span className="font-semibold text-violet-300">+{m.rewardXp} XP</span>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Progress value={m.progress / m.target} label={`${m.title} progress`} className="h-1.5" />
            <span className="shrink-0 text-xs tabular-nums text-muted">
              {Math.min(m.progress, m.target)}/{m.target}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
