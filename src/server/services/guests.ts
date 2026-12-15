import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { isUniqueViolation } from "./errors";

/**
 * Guest accounts for open testing (GUEST_MODE=true): no email, no password.
 * Age is self-declared with one checkbox, the same assurance level as the
 * self-declared date of birth used for normal sign-up. Guests use every
 * feature; the session cookie is their only way back in.
 */
export async function createGuest(db: PrismaClient): Promise<{ id: string; username: string }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const suffix = randomBytes(4).toString("hex").slice(0, 6);
    const username = `guest_${suffix}`;
    try {
      return await db.user.create({
        data: {
          username,
          // Placeholder in a reserved TLD: never receives mail.
          email: `${username}@guest.invalid`,
          ageEligibilityStatus: "ELIGIBLE",
        },
        select: { id: true, username: true },
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  throw new Error("Could not allocate a guest username");
}
