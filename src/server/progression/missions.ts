/**
 * Daily missions, match XP, streaks and achievements.
 *
 * Mission progress is DERIVED from source tables (matches, match_challenges,
 * coin_transactions) rather than incremented, so it is always correct and
 * safe to recompute any number of times. Rewards go through the ledger with
 * one idempotency key per (mission, user), so a mission pays at most once.
 *
 * No `server-only`: the realtime server calls this too.
 */
import type { PrismaClient, Prisma } from "../../generated/prisma/client";
import type { MissionType } from "../../generated/prisma/enums";
import { grantInTx } from "../economy/ledger";
import { addDays, nextStreak, utcDay } from "./time";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

export type MissionTemplate = {
  missionType: MissionType;
  title: string;
  description: string;
  targetValue: number;
  rewardCoins: number;
  rewardXp: number;
};

export const MISSION_TEMPLATES: readonly MissionTemplate[] = [
  { missionType: "COMPLETE_CHALLENGES", title: "Challenge Seeker", description: "Complete 3 challenges.", targetValue: 3, rewardCoins: 40, rewardXp: 60 },
  { missionType: "MATCH_UNIQUE_USERS", title: "Social Butterfly", description: "Match with 5 different people.", targetValue: 5, rewardCoins: 30, rewardXp: 50 },
  { missionType: "COMPLETE_SHARED_CHALLENGES", title: "Team Player", description: "Complete 2 shared challenges.", targetValue: 2, rewardCoins: 30, rewardXp: 45 },
  { missionType: "COMPLETE_SECRET_CHALLENGES", title: "Secret Agent", description: "Pull off 1 secret mission.", targetValue: 1, rewardCoins: 35, rewardXp: 50 },
  { missionType: "EARN_COINS", title: "Coin Collector", description: "Earn 100 coins from challenges.", targetValue: 100, rewardCoins: 25, rewardXp: 40 },
];

export const MISSIONS_PER_DAY = 3;

/** Deterministic daily rotation: everyone gets the same 3 missions on a given UTC day. */
export function templatesForDay(day: Date): MissionTemplate[] {
  const n = Math.floor(utcDay(day).getTime() / 86_400_000);
  const out: MissionTemplate[] = [];
  for (let i = 0; i < MISSIONS_PER_DAY; i++) out.push(MISSION_TEMPLATES[(n + i * 2) % MISSION_TEMPLATES.length]!);
  return out;
}

/** Creates today's missions if they don't exist yet (idempotent). */
export async function ensureDailyMissions(db: Db | Tx, now = new Date()) {
  const activeDate = utcDay(now);
  const templates = templatesForDay(activeDate);
  await (db as Db).dailyMission.createMany({
    data: templates.map((t) => ({ ...t, activeDate })),
    skipDuplicates: true,
  });
  return (db as Db).dailyMission.findMany({
    where: { activeDate, missionType: { in: templates.map((t) => t.missionType) } },
    orderBy: { rewardCoins: "desc" },
  });
}

/** Today's challenges this user completed (and was eligible to be rewarded for). */
async function completedChallengesToday(db: Db | Tx, userId: string, since: Date, kind?: "SHARED" | "SECRET") {
  const sharedWhere = {
    status: "COMPLETED" as const,
    completedAt: { gte: since },
    challenge: { challengeType: "SHARED" as const },
    match: { OR: [{ userOneId: userId }, { userTwoId: userId }] },
  };
  const secretWhere = {
    status: "COMPLETED" as const,
    completedAt: { gte: since },
    challenge: { challengeType: "SECRET" as const },
    secretAssigneeId: userId,
  };
  const c = db as Db;
  if (kind === "SHARED") return c.matchChallenge.count({ where: sharedWhere });
  if (kind === "SECRET") return c.matchChallenge.count({ where: secretWhere });
  const [a, b] = await Promise.all([c.matchChallenge.count({ where: sharedWhere }), c.matchChallenge.count({ where: secretWhere })]);
  return a + b;
}

export async function missionProgress(db: Db | Tx, userId: string, type: MissionType, now = new Date()): Promise<number> {
  const since = utcDay(now);
  const c = db as Db;
  switch (type) {
    case "COMPLETE_CHALLENGES":
      return completedChallengesToday(db, userId, since);
    case "COMPLETE_SHARED_CHALLENGES":
      return completedChallengesToday(db, userId, since, "SHARED");
    case "COMPLETE_SECRET_CHALLENGES":
      return completedChallengesToday(db, userId, since, "SECRET");
    case "MATCH_UNIQUE_USERS": {
      const rows = await c.match.findMany({
        where: { connectedAt: { gte: since }, OR: [{ userOneId: userId }, { userTwoId: userId }] },
        select: { userOneId: true, userTwoId: true },
      });
      return new Set(rows.map((r) => (r.userOneId === userId ? r.userTwoId : r.userOneId))).size;
    }
    case "EARN_COINS": {
      const agg = await c.coinTransaction.aggregate({
        where: { userId, transactionType: "CHALLENGE_REWARD", createdAt: { gte: since } },
        _sum: { amount: true },
      });
      return agg._sum.amount ?? 0;
    }
  }
}

export type MissionCompletion = { missionId: string; title: string; coins: number; xp: number; balance: number; level: number; leveledUp: boolean };

/**
 * Recomputes today's mission progress for a user and pays any newly finished
 * mission. Safe to call often (after matches, after challenges, on page load).
 */
export async function refreshMissions(db: Db, userId: string, now = new Date()): Promise<MissionCompletion[]> {
  const missions = await ensureDailyMissions(db, now);
  const completions: MissionCompletion[] = [];
  for (const mission of missions) {
    const progress = Math.min(mission.targetValue, await missionProgress(db, userId, mission.missionType, now));
    const um = await db.userMission.upsert({
      where: { userId_missionId: { userId, missionId: mission.id } },
      update: {},
      create: { userId, missionId: mission.id },
    });
    if (um.isCompleted) continue;
    if (progress < mission.targetValue) {
      if (progress !== um.progress) await db.userMission.update({ where: { id: um.id }, data: { progress } });
      continue;
    }
    const result = await db.$transaction(async (tx) => {
      const claimed = await tx.userMission.updateMany({
        where: { id: um.id, isCompleted: false },
        data: { progress, isCompleted: true, completedAt: now },
      });
      if (claimed.count !== 1) return null;
      return grantInTx(tx, {
        userId,
        coins: mission.rewardCoins,
        xp: mission.rewardXp,
        coinType: "MISSION_REWARD",
        xpSource: "MISSION",
        referenceId: mission.id,
        idempotencyKey: `mission:${mission.id}:${userId}`,
      });
    });
    if (result?.applied) {
      completions.push({ missionId: mission.id, title: mission.title, coins: result.coins, xp: result.xp, balance: result.balance, level: result.level, leveledUp: result.leveledUp });
    }
  }
  return completions;
}

export type MissionView = {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardCoins: number;
  rewardXp: number;
  isCompleted: boolean;
};

export async function getTodaysMissions(db: Db, userId: string, now = new Date()): Promise<MissionView[]> {
  await refreshMissions(db, userId, now);
  const missions = await ensureDailyMissions(db, now);
  const ums = await db.userMission.findMany({ where: { userId, missionId: { in: missions.map((m) => m.id) } } });
  const byMission = new Map(ums.map((u) => [u.missionId, u]));
  return missions.map((m) => {
    const um = byMission.get(m.id);
    return {
      id: m.id,
      title: m.title,
      description: m.description,
      progress: um?.progress ?? 0,
      target: m.targetValue,
      rewardCoins: m.rewardCoins,
      rewardXp: m.rewardXp,
      isCompleted: um?.isCompleted ?? false,
    };
  });
}

// ── Match participation: XP + streaks ───────────────────────────

export const MATCH_XP = 5;
export const MATCH_XP_DAILY_LIMIT = 20; // rewarded matches per day
export const STREAK_XP_PER_DAY = 10;
export const STREAK_XP_MAX = 70;

/**
 * Called once when a match's video connects. Grants participation XP (capped
 * per day) and advances the daily streak. Idempotent per (match, user).
 */
export async function recordMatchParticipation(db: Db, userId: string, matchId: string, now = new Date()) {
  return db.$transaction(async (tx) => {
    const today = utcDay(now);
    // Lock first so concurrent calls for the same user serialize.
    const rows = await tx.$queryRaw<{ current_streak: number; longest_streak: number; last_active_day: Date | null }[]>`
      SELECT "current_streak", "longest_streak", "last_active_day" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
    const u = rows[0];
    if (!u) return null;

    const matchesToday = await tx.xpEvent.count({ where: { userId, source: "MATCH", createdAt: { gte: today } } });
    if (matchesToday < MATCH_XP_DAILY_LIMIT) {
      await grantInTx(tx, { userId, coins: 0, xp: MATCH_XP, coinType: "ADMIN_ADJUSTMENT", xpSource: "MATCH", referenceId: matchId, idempotencyKey: `match:${matchId}:${userId}` });
    }

    const streak = nextStreak(u.current_streak, u.last_active_day, today);
    if (!u.last_active_day || utcDay(u.last_active_day).getTime() !== today.getTime()) {
      await tx.user.update({
        where: { id: userId },
        data: { currentStreak: streak, longestStreak: Math.max(u.longest_streak, streak), lastActiveDay: today },
      });
      await grantInTx(tx, {
        userId,
        coins: 0,
        xp: Math.min(STREAK_XP_MAX, STREAK_XP_PER_DAY * streak),
        coinType: "STREAK_REWARD",
        xpSource: "STREAK",
        referenceId: today.toISOString().slice(0, 10),
        idempotencyKey: `streak:${userId}:${today.toISOString().slice(0, 10)}`,
      });
    }
    return { streak };
  });
}

// ── Achievements ───────────────────────────────────────────────

/** Unlocks any achievements the user now qualifies for. Returns newly unlocked names. */
export async function checkAchievements(db: Db, userId: string): Promise<string[]> {
  const [user, secretDone, achievements, owned] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { totalMatches: true, totalChallengesCompleted: true, longestStreak: true } }),
    db.matchChallenge.count({ where: { status: "COMPLETED", secretAssigneeId: userId } }),
    db.achievement.findMany({ select: { id: true, slug: true, name: true } }),
    db.userAchievement.findMany({ where: { userId }, select: { achievementId: true } }),
  ]);
  if (!user) return [];
  const has = new Set(owned.map((o) => o.achievementId));
  const rules: Record<string, boolean> = {
    "first-match": user.totalMatches >= 1,
    "first-challenge": user.totalChallengesCompleted >= 1,
    "ten-challenges": user.totalChallengesCompleted >= 10,
    "streak-7": user.longestStreak >= 7,
    "secret-agent": secretDone >= 5,
  };
  const unlocked: string[] = [];
  for (const a of achievements) {
    if (!rules[a.slug] || has.has(a.id)) continue;
    const r = await db.userAchievement.createMany({ data: [{ userId, achievementId: a.id }], skipDuplicates: true });
    if (r.count) unlocked.push(a.name);
  }
  return unlocked;
}

/** Yesterday helper for tests. */
export const _internal = { addDays };
