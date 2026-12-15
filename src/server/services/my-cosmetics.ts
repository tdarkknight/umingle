import "server-only";
import { cache } from "react";
import { db } from "@/server/db";
import type { PrismaClient } from "@/generated/prisma/client";
import type { Equipped } from "@/lib/cosmetics";
import { equippedFor } from "./shop";

/** Equipped cosmetics for one user, deduplicated per request. */
export const getEquipped = cache(async (userId: string): Promise<Equipped> => {
  const map = await equippedFor(db as unknown as PrismaClient, [userId]);
  return map.get(userId) ?? { badges: [] };
});
