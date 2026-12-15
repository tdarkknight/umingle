import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { resetDatabase } from "../../../tests/db-helpers";
import { DAILY_CHALLENGE_COIN_CAP, DAILY_PAIR_REWARD_CAP, grant, payChallengeReward } from "./ledger";

const pdb = db as unknown as PrismaClient;

async function user(username: string) {
  return db.user.create({ data: { email: `${username}@example.com`, username, ageEligibilityStatus: "ELIGIBLE" }, select: { id: true } });
}

async function completedChallenge(a: string, b: string, reward = 50) {
  const ch = await db.challenge.upsert({
    where: { slug: "test" },
    update: {},
    create: { slug: "test", title: "T", description: "d", challengeType: "SHARED", difficulty: "EASY", rewardCoins: reward, rewardXp: 10, durationSeconds: 10 },
  });
  const match = await db.match.create({ data: { userOneId: a, userTwoId: b } });
  return db.matchChallenge.create({ data: { matchId: match.id, challengeId: ch.id, status: "COMPLETED", completedAt: new Date() } });
}

beforeEach(async () => {
  await resetDatabase();
});
afterAll(async () => {
  await db.$disconnect();
});

describe("ledger", () => {
  it("grants coins + XP, writes the ledger and levels up", async () => {
    const u = await user("alice");
    const r = await grant(pdb, { userId: u.id, coins: 40, xp: 120, coinType: "ADMIN_ADJUSTMENT", xpSource: "CHALLENGE", referenceId: "x", idempotencyKey: "k1" });
    expect(r).toMatchObject({ applied: true, balance: 40, totalXp: 120, level: 2, leveledUp: true });
    const row = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row).toMatchObject({ coinBalance: 40, xp: 120, level: 2 });
    expect(await db.coinTransaction.findFirstOrThrow({ where: { userId: u.id } })).toMatchObject({ amount: 40, balanceAfter: 40 });
  });

  it("is idempotent, even under concurrent duplicate requests", async () => {
    const u = await user("alice");
    const input = { userId: u.id, coins: 25, xp: 5, coinType: "ADMIN_ADJUSTMENT" as const, xpSource: "CHALLENGE" as const, referenceId: "x", idempotencyKey: "same" };
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => grant(pdb, input)));
    const applied = results.filter((r) => r.status === "fulfilled" && r.value.applied);
    expect(applied).toHaveLength(1);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).coinBalance).toBe(25);
    expect(await db.coinTransaction.count()).toBe(1);
  });

  it("serializes concurrent different grants without losing updates", async () => {
    const u = await user("alice");
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        grant(pdb, { userId: u.id, coins: 10, xp: 1, coinType: "ADMIN_ADJUSTMENT", xpSource: "CHALLENGE", referenceId: "x", idempotencyKey: `k${i}` }),
      ),
    );
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).coinBalance).toBe(100);
  });

  it("rejects negative grants", async () => {
    const u = await user("alice");
    await expect(grant(pdb, { userId: u.id, coins: -5, xp: 0, coinType: "ADMIN_ADJUSTMENT", xpSource: "CHALLENGE", referenceId: "x", idempotencyKey: "neg" })).rejects.toThrow(RangeError);
  });
});

describe("challenge rewards", () => {
  it("applies the daily coin cap but still grants XP", async () => {
    const [a, b] = [await user("alice"), await user("bob")];
    await grant(pdb, { userId: a.id, coins: DAILY_CHALLENGE_COIN_CAP - 20, xp: 0, coinType: "CHALLENGE_REWARD", xpSource: "CHALLENGE", referenceId: "x", idempotencyKey: "pre" });
    const mc = await completedChallenge(a.id, b.id, 50);
    const out = await db.$transaction((tx) => payChallengeReward(tx, { userId: a.id, partnerId: b.id, matchChallengeId: mc.id, coins: 50, xp: 10 }));
    expect(out).toMatchObject({ coins: 20, xp: 10, capped: "daily" });
    expect((await db.user.findUniqueOrThrow({ where: { id: a.id } })).totalChallengesCompleted).toBe(1);
  });

  it("stops paying the same pair after the daily pair cap", async () => {
    const [a, b] = [await user("alice"), await user("bob")];
    const outs = [];
    for (let i = 0; i < DAILY_PAIR_REWARD_CAP + 1; i++) {
      const mc = await completedChallenge(a.id, b.id, 10);
      outs.push(await db.$transaction((tx) => payChallengeReward(tx, { userId: a.id, partnerId: b.id, matchChallengeId: mc.id, coins: 10, xp: 5 })));
    }
    expect(outs.slice(0, DAILY_PAIR_REWARD_CAP).every((o) => o.coins === 10 && o.capped === null)).toBe(true);
    expect(outs.at(-1)).toMatchObject({ coins: 0, xp: 0, capped: "pair" });
    expect((await db.user.findUniqueOrThrow({ where: { id: a.id } })).coinBalance).toBe(10 * DAILY_PAIR_REWARD_CAP);
  });
});
