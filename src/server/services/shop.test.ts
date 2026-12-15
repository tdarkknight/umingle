import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { resetDatabase } from "../../../tests/db-helpers";
import { grant } from "../economy/ledger";
import { equip, equippedFor, inventory, purchase, shopCatalog } from "./shop";

const pdb = db as unknown as PrismaClient;

async function user(username: string, coins = 0) {
  const u = await db.user.create({ data: { email: `${username}@example.com`, username, ageEligibilityStatus: "ELIGIBLE" }, select: { id: true } });
  if (coins > 0) await grant(pdb, { userId: u.id, coins, xp: 0, coinType: "ADMIN_ADJUSTMENT", xpSource: "CHALLENGE", referenceId: "seed", idempotencyKey: `seed:${u.id}` });
  return u;
}

async function item(slug: string, category: "PROFILE_FRAME" | "AVATAR" | "BADGE" = "PROFILE_FRAME", price = 100, isActive = true) {
  return db.cosmeticItem.create({ data: { slug, name: slug, description: "d", category, rarity: "COMMON", price, assetUrl: `/cosmetics/${slug}.svg`, isActive } });
}

const balance = async (id: string) => (await db.user.findUniqueOrThrow({ where: { id }, select: { coinBalance: true } })).coinBalance;

beforeEach(async () => {
  await resetDatabase();
});
afterAll(async () => {
  await db.$disconnect();
});

describe("shop", () => {
  it("purchases an item: debits coins, writes a PURCHASE ledger row and adds it to inventory", async () => {
    const u = await user("alice", 250);
    const i = await item("frame-a", "PROFILE_FRAME", 100);
    expect(await purchase(pdb, u.id, i.id)).toEqual({ ok: true, balance: 150 });
    expect(await balance(u.id)).toBe(150);
    const tx = await db.coinTransaction.findFirstOrThrow({ where: { userId: u.id, transactionType: "PURCHASE" } });
    expect(tx).toMatchObject({ amount: -100, balanceAfter: 150, referenceId: i.id });
    expect((await inventory(pdb, u.id)).map((x) => x.slug)).toEqual(["frame-a"]);
  });

  it("rejects purchases the user can't afford without touching the balance", async () => {
    const u = await user("bob", 50);
    const i = await item("frame-b", "PROFILE_FRAME", 100);
    expect(await purchase(pdb, u.id, i.id)).toEqual({ ok: false, error: "INSUFFICIENT_FUNDS" });
    expect(await balance(u.id)).toBe(50);
    expect(await db.userInventory.count()).toBe(0);
    expect(await db.coinTransaction.count({ where: { transactionType: "PURCHASE" } })).toBe(0);
  });

  it("refuses unknown, inactive and already-owned items", async () => {
    const u = await user("cem", 1000);
    const retired = await item("retired", "BADGE", 10, false);
    const i = await item("frame-c");
    expect(await purchase(pdb, u.id, "nope")).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await purchase(pdb, u.id, retired.id)).toEqual({ ok: false, error: "NOT_FOR_SALE" });
    expect((await purchase(pdb, u.id, i.id)).ok).toBe(true);
    expect(await purchase(pdb, u.id, i.id)).toEqual({ ok: false, error: "ALREADY_OWNED" });
    expect(await balance(u.id)).toBe(900);
  });

  it("charges once when the same item is bought concurrently", async () => {
    const u = await user("dana", 500);
    const i = await item("frame-d", "PROFILE_FRAME", 100);
    const results = await Promise.all(Array.from({ length: 5 }, () => purchase(pdb, u.id, i.id)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.error === "ALREADY_OWNED")).toBe(true);
    expect(await balance(u.id)).toBe(400);
    expect(await db.userInventory.count({ where: { userId: u.id } })).toBe(1);
  });

  it("never lets concurrent purchases of different items overdraw the balance", async () => {
    const u = await user("eren", 250);
    const items = await Promise.all(["x1", "x2", "x3", "x4"].map((s) => item(s, "BADGE", 100)));
    const results = await Promise.all(items.map((i) => purchase(pdb, u.id, i.id)));
    expect(results.filter((r) => r.ok)).toHaveLength(2);
    expect(await balance(u.id)).toBe(50);
  });

  it("equips one item per category, but badges stack", async () => {
    const u = await user("fatma", 10_000);
    const [f1, f2, a1, b1, b2] = await Promise.all([item("f1"), item("f2"), item("a1", "AVATAR"), item("b1", "BADGE"), item("b2", "BADGE")]);
    for (const i of [f1, f2, a1, b1, b2]) expect((await purchase(pdb, u.id, i.id)).ok).toBe(true);

    await equip(pdb, u.id, f1.id, true);
    await equip(pdb, u.id, a1.id, true);
    await equip(pdb, u.id, f2.id, true); // replaces f1
    await equip(pdb, u.id, b1.id, true);
    await equip(pdb, u.id, b2.id, true);
    let eq = (await equippedFor(pdb, [u.id])).get(u.id)!;
    expect(eq.frame).toBe("f2");
    expect(eq.avatar).toBe("a1");
    expect(eq.badges.sort()).toEqual(["b1", "b2"]);

    await equip(pdb, u.id, f2.id, false);
    eq = (await equippedFor(pdb, [u.id])).get(u.id)!;
    expect(eq.frame).toBeUndefined();

    const catalog = await shopCatalog(pdb, u.id);
    expect(catalog.find((c) => c.slug === "a1")).toMatchObject({ owned: true, equipped: true });
  });

  it("can't equip items the user doesn't own", async () => {
    const u = await user("gul");
    const i = await item("f-unowned");
    expect(await equip(pdb, u.id, i.id, true)).toEqual({ ok: false });
    expect((await equippedFor(pdb, [u.id])).get(u.id)!.frame).toBeUndefined();
  });
});
