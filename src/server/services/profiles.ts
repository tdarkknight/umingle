import "server-only";
import { db } from "@/server/db";

/** Public profile by username, respecting privacy and blocks. */
export async function getPublicProfile(username: string, viewerId: string | null) {
  const user = await db.user.findFirst({
    where: { username: { equals: username, mode: "insensitive" }, accountStatus: { not: "BANNED" }, ageEligibilityStatus: "ELIGIBLE" },
    select: {
      id: true,
      username: true,
      avatarUrl: true,
      bio: true,
      level: true,
      xp: true,
      totalMatches: true,
      totalChallengesCompleted: true,
      currentStreak: true,
      profileVisibility: true,
      createdAt: true,
      achievements: {
        select: { unlockedAt: true, achievement: { select: { slug: true, name: true, description: true } } },
        orderBy: { unlockedAt: "desc" },
        take: 12,
      },
      inventory: {
        where: { equippedAt: { not: null } },
        select: { cosmeticItem: { select: { slug: true, name: true, category: true, rarity: true } } },
      },
    },
  });
  if (!user) return { status: "not_found" as const };

  const isSelf = viewerId === user.id;
  if (!isSelf && viewerId) {
    const blocked = await db.block.findFirst({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: user.id },
          { blockerId: user.id, blockedId: viewerId },
        ],
      },
      select: { id: true },
    });
    if (blocked) return { status: "not_found" as const };
  }
  if (!isSelf && user.profileVisibility === "PRIVATE") {
    return { status: "private" as const, username: user.username };
  }
  return { status: "ok" as const, isSelf, profile: user };
}

export async function getLeaderboardPreview(limit = 5) {
  return db.user.findMany({
    where: { accountStatus: "ACTIVE", ageEligibilityStatus: "ELIGIBLE", profileVisibility: "PUBLIC", xp: { gt: 0 } },
    orderBy: [{ xp: "desc" }, { createdAt: "asc" }],
    take: limit,
    select: { id: true, username: true, level: true, xp: true },
  });
}

export async function getFeaturedChallenges(limit = 4) {
  return db.challenge.findMany({
    where: { isActive: true },
    orderBy: [{ difficulty: "asc" }, { title: "asc" }],
    take: limit,
    select: { id: true, title: true, description: true, challengeType: true, difficulty: true, rewardCoins: true, rewardXp: true, durationSeconds: true },
  });
}

export async function getRecentAchievements(userId: string, limit = 3) {
  return db.userAchievement.findMany({
    where: { userId },
    orderBy: { unlockedAt: "desc" },
    take: limit,
    select: { unlockedAt: true, achievement: { select: { name: true, description: true } } },
  });
}
