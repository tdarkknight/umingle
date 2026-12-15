import type { Metadata } from "next";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { requireUser } from "@/server/auth/current-user";
import { leaderboard, type Metric, type Period } from "@/server/services/gamification";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/user-avatar";
import { Badge } from "@/components/ui/badge";
import { formatNumber, cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Leaderboard" };

const PERIODS: { value: Period; label: string }[] = [
  { value: "daily", label: "Today" },
  { value: "weekly", label: "This week" },
  { value: "all", label: "All time" },
];
const METRICS: { value: Metric; label: string }[] = [
  { value: "xp", label: "XP" },
  { value: "challenges", label: "Challenges" },
];

export default async function LeaderboardPage({ searchParams }: PageProps<"/leaderboard">) {
  const user = await requireUser();
  const sp = await searchParams;
  const period: Period = sp.period === "weekly" || sp.period === "all" ? sp.period : "daily";
  const metric: Metric = sp.metric === "challenges" ? "challenges" : "xp";
  const rows = await leaderboard(period, metric);
  const href = (p: Period, m: Metric) => `/leaderboard?period=${p}&metric=${m}`;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Trophy className="size-6 text-coin" aria-hidden /> Leaderboard
        </h1>
        <div className="flex gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] backdrop-blur p-1 text-sm" role="tablist" aria-label="Metric">
          {METRICS.map((m) => (
            <Link key={m.value} role="tab" aria-selected={metric === m.value} href={href(period, m.value)} className={cn("rounded-lg px-3 py-1.5", metric === m.value ? "bg-primary/20 text-fg" : "text-muted hover:text-fg")}>
              {m.label}
            </Link>
          ))}
        </div>
      </div>
      <div className="flex gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] backdrop-blur p-1 text-sm" role="tablist" aria-label="Period">
        {PERIODS.map((p) => (
          <Link key={p.value} role="tab" aria-selected={period === p.value} href={href(p.value, metric)} className={cn("flex-1 rounded-lg px-3 py-2 text-center", period === p.value ? "bg-brand-gradient font-semibold text-white" : "text-muted hover:text-fg")}>
            {p.label}
          </Link>
        ))}
      </div>
      <Card className="p-2">
        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted">Nobody on the board yet for this period. Go claim #1.</p>
        ) : (
          <ol>
            {rows.map((r) => (
              <li key={r.userId}>
                <Link href={`/u/${r.username}`} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-white/[0.05]", r.userId === user.id && "bg-primary/10")}>
                  <span className={cn("w-7 text-center font-bold tabular-nums", r.rank === 1 ? "text-coin" : r.rank <= 3 ? "text-violet-300" : "text-muted")}>{r.rank}</span>
                  <UserAvatar username={r.username} size={32} />
                  <span className="flex-1 truncate font-medium">
                    {r.username} {r.userId === user.id ? <Badge className="ml-1">You</Badge> : null}
                  </span>
                  <span className="text-xs text-muted">Lv {r.level}</span>
                  <span className="w-20 text-right font-semibold tabular-nums">
                    {formatNumber(r.value)} <span className="text-xs font-normal text-muted">{metric === "xp" ? "XP" : "done"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <p className="text-center text-xs text-muted">Daily and weekly boards reset at 00:00 UTC (weeks start Monday). Private profiles are not listed.</p>
    </div>
  );
}
