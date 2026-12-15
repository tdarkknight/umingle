import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { resetDatabase } from "../../../tests/db-helpers";
import { createGuest } from "./guests";

const pdb = db as unknown as PrismaClient;

beforeEach(async () => {
  await resetDatabase();
});
afterAll(async () => {
  await db.$disconnect();
});

describe("guests", () => {
  it("creates eligible guests with unique names and no password", async () => {
    const guests = await Promise.all(Array.from({ length: 10 }, () => createGuest(pdb)));
    expect(new Set(guests.map((g) => g.username)).size).toBe(10);
    for (const g of guests) expect(g.username).toMatch(/^guest_[0-9a-f]{6}$/);
    const row = await db.user.findUniqueOrThrow({ where: { id: guests[0]!.id } });
    expect(row).toMatchObject({ ageEligibilityStatus: "ELIGIBLE", passwordHash: null, accountStatus: "ACTIVE" });
    expect(row.email.endsWith("@guest.invalid")).toBe(true);
  });
});
