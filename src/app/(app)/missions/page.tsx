import type { Metadata } from "next";
import { Flame } from "lucide-react";
import { requireUser } from "@/server/auth/current-user";
import { missionsFor } from "@/server/services/gamification";
import { effectiveStreak } from "@/server/progression/time";
import { db } from "@/server/db";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MissionList } from "@/components/mission-list";
import { ResetCountdown } from "@/components/reset-countdown";

export const metadata: Metadata = { title: "Daily missions" };

export default async function MissionsPage() {
  const user = await requireUser();
  const [missions, streakRow] = await Promise.all([
    missionsFor(user.id),
    db.user.findUnique({ where: { id: user.id }, select: { currentStreak: true, longestStreak: true, lastActiveDay: true } }),
  ]);
  const streak = effectiveStreak(streakRow?.currentStreak ?? 0, streakRow?.lastActiveDay ?? null);
  const done = missions.filter((m) => m.isCompleted).length;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Daily missions</h1>
        <p className="mt-1 text-sm text-muted">
          {done}/{missions.length} done today · <ResetCountdown />
        </p>
      </div>
      <Card>
        <MissionList missions={missions} />
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <Flame className="size-5 text-orange-400" aria-hidden /> {streak}-day streak
            </CardTitle>
            <CardDescription>
              Complete at least one match a day to keep it going. Each day of your streak gives bonus XP (up to 70). Best: {streakRow?.longestStreak ?? 0} days.
            </CardDescription>
          </div>
        </CardHeader>
      </Card>
    </div>
  );
}
