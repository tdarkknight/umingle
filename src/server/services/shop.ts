/**
 * Cosmetic shop: catalogue, purchases, inventory, equipping.
 * No `server-only` so the realtime server can read equipped cosmetics.
 */
import type { PrismaClient } from "../../generated/prisma/client";
import { InsufficientFundsError, spendInTx } from "../economy/ledger";
import { CATEGORY_SLOT, EMPTY_EQUIPPED, type CosmeticCategory, type Equipped } from "../../lib/cosmetics";
import { isUniqueViolation } from "./errors";

type Db = PrismaClient;

export type PurchaseResult =
  | { ok: true; balance: number }
  | { ok: false; error: "NOT_FOUND" | "ALREADY_OWNED" | "INSUFFICIENT_FUNDS" | "NOT_FOR_SALE" };

/**
 * Buys an item. Atomic: the debit and the inventory row are written in one
 * transaction with the user row locked; the (user, item) unique index makes a
 * second purchase of the same item impossible even under races.
 */
export async function purchase(db: Db, userId: string, itemId: string): Promise<PurchaseResult> {
  const item = await db.cosmeticItem.findUnique({ where: { id: itemId }, select: { id: true, price: true, isActive: true } });
  if (!item) return { ok: false, error: "NOT_FOUND" };
  if (!item.isActive) return { ok: false, error: "NOT_FOR_SALE" };
  try {
    return await db.$transaction(async (tx) => {
      const owned = await tx.userInventory.findUnique({ where: { userId_cosmeticItemId: { userId, cosmeticItemId: item.id } } });
      if (owned) return { ok: false as const, error: "ALREADY_OWNED" as const };
      const spent = await spendInTx(tx, {
        userId,
        amount: item.price,
        type: "PURCHASE",
        referenceId: item.id,
        idempotencyKey: `purchase:${userId}:${item.id}`,
      });
      // A concurrent purchase of the same item already paid: don't charge twice.
      if (!spent.applied) return { ok: false as const, error: "ALREADY_OWNED" as const };
      await tx.userInventory.create({ data: { userId, cosmeticItemId: item.id } });
      return { ok: true as const, balance: spent.balance };
    });
  } catch (err) {
    if (err instanceof InsufficientFundsError) return { ok: false, error: "INSUFFICIENT_FUNDS" };
    if (isUniqueViolation(err)) return { ok: false, error: "ALREADY_OWNED" };
    throw err;
  }
}

/** Equips an owned item; unequips others in the same category (badges stack). */
export async function equip(db: Db, userId: string, itemId: string, on: boolean): Promise<{ ok: boolean }> {
  const owned = await db.userInventory.findUnique({
    where: { userId_cosmeticItemId: { userId, cosmeticItemId: itemId } },
    select: { id: true, cosmeticItem: { select: { category: true } } },
  });
  if (!owned) return { ok: false };
  const category = owned.cosmeticItem.category;
  await db.$transaction(async (tx) => {
    if (on && category !== "BADGE") {
      await tx.userInventory.updateMany({
        where: { userId, equippedAt: { not: null }, cosmeticItem: { category } },
        data: { equippedAt: null },
      });
    }
    await tx.userInventory.update({ where: { id: owned.id }, data: { equippedAt: on ? new Date() : null } });
  });
  return { ok: true };
}

export async function equippedFor(db: Db, userIds: string[]): Promise<Map<string, Equipped>> {
  const rows = await db.userInventory.findMany({
    where: { userId: { in: userIds }, equippedAt: { not: null } },
    select: { userId: true, cosmeticItem: { select: { slug: true, category: true } } },
  });
  const out = new Map<string, Equipped>(userIds.map((id) => [id, { ...EMPTY_EQUIPPED, badges: [] }]));
  for (const r of rows) {
    const e = out.get(r.userId)!;
    const slot = CATEGORY_SLOT[r.cosmeticItem.category as CosmeticCategory];
    if (slot === "badges") e.badges.push(r.cosmeticItem.slug);
    else e[slot] = r.cosmeticItem.slug;
  }
  return out;
}

export async function shopCatalog(db: Db, userId: string) {
  const [items, owned] = await Promise.all([
    db.cosmeticItem.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { price: "asc" }],
      select: { id: true, slug: true, name: true, description: true, category: true, rarity: true, price: true },
    }),
    db.userInventory.findMany({ where: { userId }, select: { cosmeticItemId: true, equippedAt: true } }),
  ]);
  const ownedMap = new Map(owned.map((o) => [o.cosmeticItemId, o.equippedAt !== null]));
  return items.map((i) => ({ ...i, owned: ownedMap.has(i.id), equipped: ownedMap.get(i.id) ?? false }));
}

export async function inventory(db: Db, userId: string) {
  const rows = await db.userInventory.findMany({
    where: { userId },
    orderBy: { purchasedAt: "desc" },
    select: {
      purchasedAt: true,
      equippedAt: true,
      cosmeticItem: { select: { id: true, slug: true, name: true, description: true, category: true, rarity: true } },
    },
  });
  return rows.map((r) => ({ ...r.cosmeticItem, purchasedAt: r.purchasedAt, equipped: r.equippedAt !== null }));
}
