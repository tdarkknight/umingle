import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { grant } from "@/server/economy/ledger";
import { resetDatabase } from "../../../tests/db-helpers";
import { leaderboard, walletFor } from "./gamification";

const pdb = db as unknown as PrismaClient;

async function user(username: string, extra: Record<string, unknown> = {}) {
  return db.user.create({ data: { email: `${username}@example.com`, username, ageEligibilityStatus: "ELIGIBLE", ...extra }, select: { id: true } });
}
const xp = (userId: string, amount: number, key: string, source: "CHALLENGE" | "MATCH" = "CHALLENGE") =>
  grant(pdb, { userId, coins: 0, xp: amount, coinType: "ADMIN_ADJUSTMENT", xpSource: source, referenceId: key, idempotencyKey: key });

beforeEach(async () => {
  await resetDatabase();
});
afterAll(async () => {
  await db.$disconnect();
});

describe("leaderboard", () => {
  it("ranks by XP earned in the period and hides private, banned and ineligible users", async () => {
    const a = await user("alice");
    const b = await user("bob");
    const hidden = await user("hidden", { profileVisibility: "PRIVATE" });
    const banned = await user("banned", { accountStatus: "BANNED" });
    await xp(a.id, 50, "a1");
    await xp(b.id, 80, "b1", "MATCH");
    await xp(hidden.id, 999, "h1");
    await xp(banned.id, 999, "x1");

    const daily = await leaderboard("daily", "xp");
    expect(daily.map((r) => r.username)).toEqual(["bob", "alice"]);
    expect(daily[0]).toMatchObject({ rank: 1, value: 80 });

    const challenges = await leaderboard("weekly", "challenges");
    expect(challenges.map((r) => [r.username, r.value])).toEqual([["alice", 1]]);

    const all = await leaderboard("all", "xp");
    expect(all.map((r) => r.username)).toEqual(["bob", "alice"]);
  });

  it("excludes XP from before today on the daily board", async () => {
    const a = await user("alice");
    await xp(a.id, 50, "old");
    await db.xpEvent.updateMany({ data: { createdAt: new Date(Date.now() - 3 * 86_400_000) } });
    expect(await leaderboard("daily", "xp")).toEqual([]);
    expect((await leaderboard("all", "xp"))[0]?.value).toBe(50);
  });
});

describe("wallet", () => {
  it("pages transactions newest first", async () => {
    const a = await user("alice");
    for (let i = 0; i < 30; i++) {
      await grant(pdb, { userId: a.id, coins: 1, xp: 0, coinType: "CHALLENGE_REWARD", xpSource: "CHALLENGE", referenceId: "r", idempotencyKey: `w${i}` });
    }
    const p1 = await walletFor(a.id, 1);
    expect(p1).toMatchObject({ total: 30, pages: 2, earnedToday: 30 });
    expect(p1.rows[0]!.balanceAfter).toBe(30);
    expect((await walletFor(a.id, 2)).rows).toHaveLength(5);
  });
});
