import type { Metadata } from "next";
import Link from "next/link";
import { Award, Flame, Swords, Trophy, Video } from "lucide-react";
import { requireUser, isSuspended } from "@/server/auth/current-user";
import { getFeaturedChallenges, getLeaderboardPreview, getRecentAchievements } from "@/server/services/profiles";
import { levelFromXp } from "@/lib/progression";
import { formatNumber } from "@/lib/utils";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CoinAmount } from "@/components/ui/coin";
import { UserAvatar } from "@/components/ui/user-avatar";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ChallengeCard } from "@/components/challenge-card";
import { MissionList } from "@/components/mission-list";
import { missionsFor } from "@/server/services/gamification";
import { effectiveStreak } from "@/server/progression/time";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser();
  const [challenges, leaders, achievements, missions, streakRow] = await Promise.all([
    getFeaturedChallenges(4),
    getLeaderboardPreview(5),
    getRecentAchievements(user.id, 3),
    missionsFor(user.id),
    db.user.findUnique({ where: { id: user.id }, select: { currentStreak: true, lastActiveDay: true } }),
  ]);
  const streak = effectiveStreak(streakRow?.currentStreak ?? 0, streakRow?.lastActiveDay ?? null);
  const progress = levelFromXp(user.xp);
  const suspended = isSuspended(user);

  return (
    <div className="space-y-6">
      {suspended ? (
        <Alert tone="warning">
          Your account is suspended{user.suspendedUntil ? ` until ${user.suspendedUntil.toUTCString()}` : ""}. You can&apos;t join matches until then.
        </Alert>
      ) : null}

      {/* Hero: identity + primary action */}
      <Card className="bg-glow flex flex-col gap-6 p-6 md:flex-row md:items-center">
        <div className="flex items-center gap-4">
          <UserAvatar username={user.username} size={64} />
          <div>
            <p className="text-sm text-muted">Welcome back,</p>
            <h1 className="text-2xl font-bold tracking-tight">{user.username}</h1>
            <div className="mt-1 flex items-center gap-2">
              <Badge variant="primary">Level {progress.level}</Badge>
              <CoinAmount amount={user.coinBalance} className="text-sm" />
            </div>
          </div>
        </div>
        <div className="flex-1 md:px-6">
          <div className="mb-1.5 flex justify-between text-xs text-muted">
            <span>XP to level {progress.level + 1}</span>
            <span className="tabular-nums">
              {formatNumber(progress.xpIntoLevel)} / {formatNumber(progress.xpForNextLevel)}
            </span>
          </div>
          <Progress value={progress.ratio} label={`Level ${progress.level} progress`} />
        </div>
        <div className="flex flex-col items-start gap-1 md:items-end">
          {suspended ? (
            <span aria-disabled="true" className="inline-flex h-12 cursor-not-allowed items-center gap-2 rounded-xl bg-brand-gradient px-6 font-semibold text-white opacity-50">
              <Video className="size-5" aria-hidden />
              Start Matching
            </span>
          ) : (
            <Link href="/chat" className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-gradient px-6 font-semibold text-white shadow-lg shadow-primary/20 hover:brightness-110">
              <Video className="size-5" aria-hidden />
              Start Matching
            </Link>
          )}
          <span className="text-xs text-muted">18+ · Be kind · Report anything off</span>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat icon={<Video className="size-4" />} label="Matches" value={user.totalMatches} />
        <Stat icon={<Swords className="size-4" />} label="Challenges done" value={user.totalChallengesCompleted} />
        <Stat icon={<Flame className="size-4" />} label="Day streak" value={streak} />
        <Stat icon={<Award className="size-4" />} label="Lifetime XP" value={user.xp} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Featured challenges</CardTitle>
              <CardDescription>What you&apos;ll play with your matches.</CardDescription>
            </div>
          </CardHeader>
          {challenges.length === 0 ? (
            <EmptyState text="No challenges yet. Run the database seed to add the starter set." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {challenges.map((c) => (
                <ChallengeCard key={c.id} challenge={c} />
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Daily missions</CardTitle>
              <Link href="/missions" className="text-xs text-muted hover:text-fg">
                View all
              </Link>
            </CardHeader>
            <MissionList missions={missions} compact />
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Top players</CardTitle>
              <Link href="/leaderboard" className="text-xs text-muted hover:text-fg">
                <Trophy className="mr-1 inline size-4 text-coin" aria-hidden />
                Full board
              </Link>
            </CardHeader>
            {leaders.length === 0 ? (
              <EmptyState text="No one has earned XP yet. Be the first." />
            ) : (
              <ol className="space-y-2">
                {leaders.map((l, i) => (
                  <li key={l.id}>
                    <Link href={`/u/${l.username}`} className="flex items-center gap-3 rounded-lg p-1.5 hover:bg-surface-2">
                      <span className="w-5 text-center text-sm font-bold text-muted">{i + 1}</span>
                      <UserAvatar username={l.username} size={28} />
                      <span className="flex-1 truncate text-sm">{l.username}</span>
                      <span className="text-xs text-muted">Lv {l.level}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent achievements</CardTitle>
            </CardHeader>
            {achievements.length === 0 ? (
              <EmptyState text="Complete challenges to unlock your first badge." />
            ) : (
              <ul className="space-y-2">
                {achievements.map((a) => (
                  <li key={a.achievement.name} className="text-sm">
                    <span className="font-medium">{a.achievement.name}</span>
                    <span className="block text-xs text-muted">{a.achievement.description}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-xs text-muted">
        {icon}
        {label}
      </div>
      <p className="mt-1 text-2xl font-bold tabular-nums">{formatNumber(value)}</p>
    </Card>
  );
}

function EmptyState({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted">{text}</p>;
}
