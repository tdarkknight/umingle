import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { resetDatabase } from "../../../tests/db-helpers";
import {
  MATCH_XP,
  MATCH_XP_DAILY_LIMIT,
  MISSION_TEMPLATES,
  checkAchievements,
  ensureDailyMissions,
  getTodaysMissions,
  recordMatchParticipation,
  refreshMissions,
  templatesForDay,
} from "./missions";

const pdb = db as unknown as PrismaClient;
const NOW = new Date("2026-12-15T12:00:00Z");

async function user(username: string) {
  return db.user.create({ data: { email: `${username}@example.com`, username, ageEligibilityStatus: "ELIGIBLE" }, select: { id: true } });
}

async function connectedMatch(a: string, b: string, at = NOW) {
  return db.match.create({ data: { userOneId: a, userTwoId: b, status: "ENDED", connectedAt: at, startedAt: at } });
}

beforeEach(async () => {
  await resetDatabase();
});
afterAll(async () => {
  await db.$disconnect();
});

describe("daily missions", () => {
  it("rotates three distinct missions per day, the same for everyone", () => {
    const today = templatesForDay(NOW);
    expect(new Set(today.map((t) => t.missionType)).size).toBe(3);
    expect(templatesForDay(new Date("2026-12-15T23:00:00Z"))).toEqual(today);
    const week = new Set(Array.from({ length: 5 }, (_, i) => templatesForDay(new Date(NOW.getTime() + i * 86_400_000)).map((t) => t.missionType).join()));
    expect(week.size).toBeGreaterThan(1);
    expect(MISSION_TEMPLATES.length).toBeGreaterThanOrEqual(3);
  });

  it("creates the day's missions once", async () => {
    await ensureDailyMissions(pdb, NOW);
    await ensureDailyMissions(pdb, NOW);
    expect(await db.dailyMission.count()).toBe(3);
  });

  it("derives match progress from real matches and pays a finished mission exactly once", async () => {
    // Find a day whose rotation includes the unique-matches mission.
    let day = NOW;
    while (!templatesForDay(day).some((t) => t.missionType === "MATCH_UNIQUE_USERS")) day = new Date(day.getTime() + 86_400_000);
    const me = await user("me");
    const others = await Promise.all(["p1", "p2", "p3", "p4", "p5"].map(user));
    for (const o of others.slice(0, 4)) await connectedMatch(me.id, o.id, day);
    await connectedMatch(me.id, others[0]!.id, day); // repeat partner doesn't count twice

    let views = await getTodaysMissions(pdb, me.id, day);
    expect(views.find((v) => v.title === "Social Butterfly")).toMatchObject({ progress: 4, target: 5, isCompleted: false });

    await connectedMatch(others[4]!.id, me.id, day);
    const [first, second] = await Promise.all([refreshMissions(pdb, me.id, day), refreshMissions(pdb, me.id, day)]);
    const paid = [...first, ...second].filter((c) => c.title === "Social Butterfly");
    expect(paid).toHaveLength(1);
    views = await getTodaysMissions(pdb, me.id, day);
    expect(views.find((v) => v.title === "Social Butterfly")).toMatchObject({ progress: 5, isCompleted: true });
    expect(await db.coinTransaction.count({ where: { userId: me.id, transactionType: "MISSION_REWARD" } })).toBe(1);
  });
});

describe("match participation", () => {
  it("grants match XP once per match and builds a streak", async () => {
    const [a, b] = [await user("a"), await user("b")];
    const m = await connectedMatch(a.id, b.id);
    await recordMatchParticipation(pdb, a.id, m.id, NOW);
    await recordMatchParticipation(pdb, a.id, m.id, NOW);
    let u = await db.user.findUniqueOrThrow({ where: { id: a.id } });
    expect(u).toMatchObject({ xp: MATCH_XP + 10, currentStreak: 1, longestStreak: 1 });

    const tomorrow = new Date(NOW.getTime() + 86_400_000);
    const m2 = await connectedMatch(a.id, b.id, tomorrow);
    await recordMatchParticipation(pdb, a.id, m2.id, tomorrow);
    u = await db.user.findUniqueOrThrow({ where: { id: a.id } });
    expect(u).toMatchObject({ currentStreak: 2, xp: MATCH_XP * 2 + 10 + 20 });

    const later = new Date(NOW.getTime() + 5 * 86_400_000);
    const m3 = await connectedMatch(a.id, b.id, later);
    await recordMatchParticipation(pdb, a.id, m3.id, later);
    expect((await db.user.findUniqueOrThrow({ where: { id: a.id } })).currentStreak).toBe(1);
  });

  it("caps match XP per day", async () => {
    const [a, b] = [await user("a"), await user("b")];
    for (let i = 0; i < MATCH_XP_DAILY_LIMIT + 3; i++) {
      const m = await connectedMatch(a.id, b.id);
      await recordMatchParticipation(pdb, a.id, m.id, NOW);
    }
    expect(await db.xpEvent.count({ where: { userId: a.id, source: "MATCH" } })).toBe(MATCH_XP_DAILY_LIMIT);
  });
});

describe("achievements", () => {
  it("unlocks once when earned", async () => {
    await db.achievement.create({ data: { slug: "first-match", name: "First Hello", description: "d", iconUrl: "/x.svg" } });
    const a = await user("a");
    expect(await checkAchievements(pdb, a.id)).toEqual([]);
    await db.user.update({ where: { id: a.id }, data: { totalMatches: 1 } });
    expect(await checkAchievements(pdb, a.id)).toEqual(["First Hello"]);
    expect(await checkAchievements(pdb, a.id)).toEqual([]);
  });
});
