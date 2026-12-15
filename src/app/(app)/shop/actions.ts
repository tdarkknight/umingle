"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { equip, purchase } from "@/server/services/shop";
import { rateLimit } from "@/server/rate-limit";

const pdb = db as unknown as PrismaClient;

export type ShopActionState = { ok?: boolean; message?: string; itemId?: string };

const MESSAGES: Record<string, string> = {
  NOT_FOUND: "That item doesn't exist.",
  NOT_FOR_SALE: "That item isn't for sale.",
  ALREADY_OWNED: "You already own this.",
  INSUFFICIENT_FUNDS: "Not enough coins yet. Complete challenges to earn more.",
};

export async function purchaseAction(_prev: ShopActionState, formData: FormData): Promise<ShopActionState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const itemId = String(formData.get("itemId") ?? "");
  if (!rateLimit(`purchase:${user.id}`, 20, 60_000).ok) return { ok: false, message: "Slow down a little.", itemId };
  const result = await purchase(pdb, user.id, itemId);
  if (!result.ok) return { ok: false, message: MESSAGES[result.error], itemId };
  revalidatePath("/", "layout");
  return { ok: true, message: "Purchased! Equip it from your inventory.", itemId };
}

export async function equipAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const itemId = String(formData.get("itemId") ?? "");
  const on = formData.get("on") === "1";
  await equip(pdb, user.id, itemId, on);
  revalidatePath("/", "layout");
}
