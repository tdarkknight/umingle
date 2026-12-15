import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/server/db";
import { readSession } from "./session";

export const currentUserSelect = {
  id: true,
  email: true,
  username: true,
  avatarUrl: true,
  bio: true,
  role: true,
  level: true,
  xp: true,
  coinBalance: true,
  totalMatches: true,
  totalChallengesCompleted: true,
  currentStreak: true,
  profileVisibility: true,
  accountStatus: true,
  suspendedUntil: true,
  ageEligibilityStatus: true,
  passwordHash: true,
  createdAt: true,
} as const;

/**
 * The signed-in user for this request, or null. Memoized per request with
 * React `cache`, so layouts and pages can both call it for free.
 * Banned accounts are treated as signed out.
 */
export const getCurrentUser = cache(async () => {
  const session = await readSession();
  if (!session) return null;
  const user = await db.user.findUnique({ where: { id: session.userId }, select: currentUserSelect });
  if (!user || user.accountStatus === "BANNED") return null;
  const { passwordHash, ...rest } = user;
  return { ...rest, hasPassword: passwordHash !== null };
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Signed in AND finished onboarding (age check passed). */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(process.env.GUEST_MODE === "true" ? "/start" : "/login");
  if (user.ageEligibilityStatus === "PENDING") redirect("/onboarding");
  if (user.ageEligibilityStatus === "INELIGIBLE") redirect("/ineligible");
  return user;
}

export function isSuspended(user: Pick<CurrentUser, "accountStatus" | "suspendedUntil">, now = new Date()) {
  return user.accountStatus === "SUSPENDED" && (!user.suspendedUntil || user.suspendedUntil > now);
}
