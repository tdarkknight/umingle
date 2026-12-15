import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Lock, Flame, Swords, Video } from "lucide-react";
import { getCurrentUser } from "@/server/auth/current-user";
import { getPublicProfile } from "@/server/services/profiles";
import { levelFromXp } from "@/lib/progression";
import { formatNumber } from "@/lib/utils";
import { SiteFooter, SiteHeader } from "@/components/layout/site-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { UserAvatar, Username } from "@/components/ui/user-avatar";
import { BADGES, CATEGORY_SLOT, THEMES, type CosmeticCategory, type Equipped } from "@/lib/cosmetics";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${decodeURIComponent(username)}` };
}

export default async function ProfilePage({ params }: PageProps<"/u/[username]">) {
  const { username } = await params;
  const viewer = await getCurrentUser();
  const result = await getPublicProfile(decodeURIComponent(username), viewer?.id ?? null);
  if (result.status === "not_found") notFound();

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 animate-fade-in">
        {result.status === "private" ? (
          <Card className="flex flex-col items-center gap-3 py-12 text-center">
            <UserAvatar username={result.username} size={80} />
            <h1 className="text-2xl font-bold">{result.username}</h1>
            <p className="inline-flex items-center gap-1.5 text-sm text-muted">
              <Lock className="size-4" aria-hidden /> This profile is private.
            </p>
          </Card>
        ) : (
          <ProfileView profile={result.profile} isSelf={result.isSelf} />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

type Profile = Extract<Awaited<ReturnType<typeof getPublicProfile>>, { status: "ok" }>["profile"];

function ProfileView({ profile, isSelf }: { profile: Profile; isSelf: boolean }) {
  const progress = levelFromXp(profile.xp);
  const eq: Equipped = { badges: [] };
  for (const { cosmeticItem: c } of profile.inventory) {
    const slot = CATEGORY_SLOT[c.category as CosmeticCategory];
    if (slot === "badges") eq.badges.push(c.slug);
    else eq[slot] = c.slug;
  }
  return (
    <div className="space-y-6">
      <Card className={cn("flex flex-col items-center gap-4 p-8 text-center sm:flex-row sm:text-left", (eq.theme && THEMES[eq.theme]) || "bg-glow")}>
        <UserAvatar username={profile.username} size={96} avatar={eq.avatar} frame={eq.frame} />
        <div className="flex-1">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <h1 className="text-3xl font-bold tracking-tight">
              <Username name={profile.username} effect={eq.nameEffect} />
            </h1>
            <Badge variant="primary">Level {progress.level}</Badge>
            {isSelf ? <Badge>You</Badge> : null}
          </div>
          {profile.bio ? <p className="mt-2 text-muted">{profile.bio}</p> : null}
          <div className="mt-4 max-w-sm">
            <div className="mb-1 flex justify-between text-xs text-muted">
              <span>Level {progress.level}</span>
              <span className="tabular-nums">
                {formatNumber(progress.xpIntoLevel)} / {formatNumber(progress.xpForNextLevel)} XP
              </span>
            </div>
            <Progress value={progress.ratio} label="Level progress" />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-3 gap-4">
        <Stat icon={<Video className="size-4" />} label="Matches" value={profile.totalMatches} />
        <Stat icon={<Swords className="size-4" />} label="Challenges" value={profile.totalChallengesCompleted} />
        <Stat icon={<Flame className="size-4" />} label="Streak" value={profile.currentStreak} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Badges</CardTitle>
        </CardHeader>
        {eq.badges.length > 0 ? (
          <ul className="mb-3 flex flex-wrap gap-2" aria-label="Cosmetic badges">
            {eq.badges.map((b) => (
              <li key={b}>
                <Badge variant="primary">{BADGES[b] ?? b}</Badge>
              </li>
            ))}
          </ul>
        ) : null}
        {profile.achievements.length === 0 && eq.badges.length === 0 ? (
          <p className="text-sm text-muted">No badges yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {profile.achievements.map((a) => (
              <li key={a.achievement.slug}>
                <Badge variant="accent" title={a.achievement.description}>
                  {a.achievement.name}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="text-center text-xs text-muted">Member since {profile.createdAt.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</p>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <Card className="p-4 text-center">
      <div className="flex items-center justify-center gap-1.5 text-xs text-muted">
        {icon}
        {label}
      </div>
      <p className="mt-1 text-2xl font-bold tabular-nums">{formatNumber(value)}</p>
    </Card>
  );
}
