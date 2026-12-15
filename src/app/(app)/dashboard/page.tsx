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
      <Card className="ring-gradient relative flex flex-col gap-6 overflow-hidden p-6 md:flex-row md:items-center md:p-7">
        <div aria-hidden className="pointer-events-none absolute -left-20 -top-24 size-72 rounded-full bg-violet-600/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 right-10 size-72 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="relative flex items-center gap-4">
          <UserAvatar username={user.username} size={68} />
          <div>
            <p className="text-sm text-muted">Welcome back,</p>
            <h1 className="text-3xl font-bold">{user.username}</h1>
            <div className="mt-1 flex items-center gap-2">
              <Badge variant="primary">Level {progress.level}</Badge>
              <CoinAmount amount={user.coinBalance} className="text-sm" />
            </div>
          </div>
        </div>
        <div className="relative flex-1 md:px-6">
          <div className="mb-1.5 flex justify-between text-xs text-muted">
            <span className="font-medium">XP to level {progress.level + 1}</span>
            <span className="tabular-nums">
              {formatNumber(progress.xpIntoLevel)} / {formatNumber(progress.xpForNextLevel)}
            </span>
          </div>
          <Progress value={progress.ratio} label={`Level ${progress.level} progress`} className="h-2.5" />
        </div>
        <div className="relative flex flex-col items-center gap-1.5 md:items-end">
          {suspended ? (
            <span aria-disabled="true" className="inline-flex h-13 cursor-not-allowed items-center gap-2 rounded-full bg-brand-gradient px-7 font-semibold text-white opacity-50">
              <Video className="size-5" aria-hidden />
              Start Matching
            </span>
          ) : (
            <Link href="/chat" className="btn-shine inline-flex h-13 w-full items-center justify-center gap-2 rounded-full md:w-auto bg-brand-gradient px-7 font-semibold text-white shadow-[0_10px_34px_-6px_rgb(139_92_246_/_0.7)] transition-transform hover:-translate-y-0.5">
              <Video className="size-5" aria-hidden />
              Start Matching
            </Link>
          )}
          <span className="text-xs text-muted">18+ · Be kind · Report anything off</span>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat icon={<Video className="size-4" />} tint="text-violet-300 bg-violet-500/15 border-violet-400/20" label="Matches" value={user.totalMatches} />
        <Stat icon={<Swords className="size-4" />} tint="text-sky-300 bg-sky-500/15 border-sky-400/20" label="Challenges done" value={user.totalChallengesCompleted} />
        <Stat icon={<Flame className="size-4" />} tint="text-orange-300 bg-orange-500/15 border-orange-400/20" label="Day streak" value={streak} />
        <Stat icon={<Award className="size-4" />} tint="text-pink-300 bg-pink-500/15 border-pink-400/20" label="Lifetime XP" value={user.xp} />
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
                    <Link href={`/u/${l.username}`} className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-white/[0.05]">
                      <span className={`w-5 text-center font-display text-sm font-bold ${i === 0 ? "text-coin" : i === 1 ? "text-slate-300" : i === 2 ? "text-orange-300" : "text-muted"}`}>{i + 1}</span>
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

function Stat({ icon, label, value, tint }: { icon: React.ReactNode; label: string; value: number; tint: string }) {
  return (
    <Card className="p-4 transition-transform duration-300 hover:-translate-y-0.5">
      <div className="flex items-center gap-2.5 text-xs text-muted">
        <span className={`grid size-8 place-items-center rounded-lg border ${tint}`}>{icon}</span>
        {label}
      </div>
      <p className="mt-3 font-display text-3xl font-bold tabular-nums">{formatNumber(value)}</p>
    </Card>
  );
}

function EmptyState({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-6 text-center text-sm text-muted">{text}</p>;
}
