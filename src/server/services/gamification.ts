import "server-only";
import { db } from "@/server/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { getTodaysMissions } from "@/server/progression/missions";
import { utcDay, utcWeekStart } from "@/server/progression/time";

const pdb = db as unknown as PrismaClient;

export function missionsFor(userId: string) {
  return getTodaysMissions(pdb, userId);
}

export const PAGE_SIZE = 25;

export async function walletFor(userId: string, page: number) {
  const skip = Math.max(0, page - 1) * PAGE_SIZE;
  const [rows, total, earnedToday] = await Promise.all([
    db.coinTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip,
      take: PAGE_SIZE,
      select: { id: true, amount: true, balanceAfter: true, transactionType: true, createdAt: true },
    }),
    db.coinTransaction.count({ where: { userId } }),
    db.coinTransaction.aggregate({
      where: { userId, amount: { gt: 0 }, createdAt: { gte: utcDay() } },
      _sum: { amount: true },
    }),
  ]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), earnedToday: earnedToday._sum.amount ?? 0 };
}

export type Period = "daily" | "weekly" | "all";
export type Metric = "xp" | "challenges";

export type LeaderRow = { rank: number; userId: string; username: string; level: number; value: number };

const visible = { accountStatus: "ACTIVE", profileVisibility: "PUBLIC", ageEligibilityStatus: "ELIGIBLE" } as const;

/**
 * Leaderboards rank only positive, earned progress (XP, completed challenges).
 * Never reports, skips or anything that could reward bad behaviour.
 * Private profiles are hidden.
 */
export async function leaderboard(period: Period, metric: Metric, limit = 50): Promise<LeaderRow[]> {
  if (period === "all") {
    const users = await db.user.findMany({
      where: { ...visible, ...(metric === "xp" ? { xp: { gt: 0 } } : { totalChallengesCompleted: { gt: 0 } }) },
      orderBy: metric === "xp" ? [{ xp: "desc" }, { createdAt: "asc" }] : [{ totalChallengesCompleted: "desc" }, { xp: "desc" }],
      take: limit,
      select: { id: true, username: true, level: true, xp: true, totalChallengesCompleted: true },
    });
    return users.map((u, i) => ({ rank: i + 1, userId: u.id, username: u.username, level: u.level, value: metric === "xp" ? u.xp : u.totalChallengesCompleted }));
  }

  const since = period === "daily" ? utcDay() : utcWeekStart();
  const grouped =
    metric === "xp"
      ? await db.xpEvent.groupBy({
          by: ["userId"],
          where: { createdAt: { gte: since }, user: visible },
          _sum: { amount: true },
          orderBy: { _sum: { amount: "desc" } },
          take: limit,
        })
      : await db.xpEvent.groupBy({
          by: ["userId"],
          where: { createdAt: { gte: since }, source: "CHALLENGE", user: visible },
          _count: { _all: true },
          orderBy: { _count: { userId: "desc" } },
          take: limit,
        });
  const users = await db.user.findMany({ where: { id: { in: grouped.map((g) => g.userId) } }, select: { id: true, username: true, level: true } });
  const byId = new Map(users.map((u) => [u.id, u]));
  return grouped.flatMap((g, i) => {
    const u = byId.get(g.userId);
    if (!u) return [];
    const value = "_sum" in g ? (g._sum?.amount ?? 0) : ((g as { _count: { _all: number } })._count._all ?? 0);
    return [{ rank: i + 1, userId: u.id, username: u.username, level: u.level, value }];
  });
}
