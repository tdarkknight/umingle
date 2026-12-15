import "server-only";
import { db } from "@/server/db";
import { checkAgeEligibility, parseDateOfBirth } from "@/lib/age";
import { hashPassword, verifyPassword, burnPasswordCheck } from "@/server/auth/password";
import { generateToken, hashToken } from "@/server/auth/tokens";
import { consumeInvite } from "./invites";
import { isUniqueViolation, uniqueViolationField } from "./errors";
import type { GoogleProfile } from "@/server/auth/google";

export type FieldErrors = Record<string, string>;
export type Result<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors };

const fail = (errors: FieldErrors): { ok: false; errors: FieldErrors } => ({ ok: false, errors });

export const UNDERAGE_MESSAGE = "UMingle is only for adults aged 18 and over.";

function ageError(dobString: string): { dob: Date } | { error: string } {
  const dob = parseDateOfBirth(dobString);
  if (!dob) return { error: "Enter a valid date of birth." };
  const check = checkAgeEligibility(dob);
  if (!check.ok) {
    if (check.reason === "underage") return { error: UNDERAGE_MESSAGE };
    return { error: "Enter a valid date of birth." };
  }
  return { dob };
}

async function usernameTaken(username: string, exceptUserId?: string) {
  const existing = await db.user.findFirst({
    where: { username: { equals: username, mode: "insensitive" }, NOT: exceptUserId ? { id: exceptUserId } : undefined },
    select: { id: true },
  });
  return existing !== null;
}

export type RegisterInput = {
  email: string;
  username: string;
  password: string;
  dateOfBirth: string;
  inviteCode?: string;
};

/**
 * Creates a password account. Underage sign-ups are rejected before anything
 * is written, so we never store a minor's data.
 */
export async function registerWithPassword(
  input: RegisterInput,
  opts: { inviteOnly: boolean },
): Promise<Result<{ userId: string }>> {
  const age = ageError(input.dateOfBirth);
  if ("error" in age) return fail({ dateOfBirth: age.error });

  if (opts.inviteOnly && !input.inviteCode) {
    return fail({ inviteCode: "UMingle is in invite-only beta. Enter your invite code." });
  }

  const [emailExists, nameTaken] = await Promise.all([
    db.user.findFirst({ where: { email: { equals: input.email, mode: "insensitive" } }, select: { id: true } }),
    usernameTaken(input.username),
  ]);
  // Generic email message: do not confirm whether an address is registered.
  if (emailExists) return fail({ email: "This email can't be used. Try signing in instead." });
  if (nameTaken) return fail({ username: "That username is taken." });

  const passwordHash = await hashPassword(input.password);

  try {
    const user = await db.$transaction(async (tx) => {
      let inviteCodeId: string | null = null;
      if (input.inviteCode) {
        inviteCodeId = await consumeInvite(tx, input.inviteCode);
        if (!inviteCodeId) throw new InviteError();
      }
      return tx.user.create({
        data: {
          email: input.email,
          username: input.username,
          passwordHash,
          dateOfBirth: age.dob,
          ageEligibilityStatus: "ELIGIBLE",
          inviteCodeId,
        },
        select: { id: true },
      });
    });
    return { ok: true, value: { userId: user.id } };
  } catch (err) {
    if (err instanceof InviteError) return fail({ inviteCode: "That invite code is invalid, used up or expired." });
    if (isUniqueViolation(err)) {
      const field = uniqueViolationField(err);
      if (field === "username") return fail({ username: "That username is taken." });
      return fail({ email: "This email can't be used. Try signing in instead." });
    }
    throw err;
  }
}

class InviteError extends Error {}

export type AuthFailure = "invalid" | "banned";

export async function authenticateWithPassword(
  email: string,
  password: string,
): Promise<{ ok: true; userId: string } | { ok: false; reason: AuthFailure }> {
  const user = await db.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, passwordHash: true, accountStatus: true },
  });
  if (!user || !user.passwordHash) {
    await burnPasswordCheck(password);
    return { ok: false, reason: "invalid" };
  }
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return { ok: false, reason: "invalid" };
  if (user.accountStatus === "BANNED") return { ok: false, reason: "banned" };
  return { ok: true, userId: user.id };
}

const RESET_TTL_MS = 60 * 60 * 1000;

/** Returns a raw token to email, or null if no password account exists (caller must not reveal which). */
export async function createPasswordResetToken(email: string): Promise<{ token: string; email: string } | null> {
  const user = await db.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, accountStatus: { not: "BANNED" } },
    select: { id: true, email: true },
  });
  if (!user) return null;
  const token = generateToken();
  await db.$transaction([
    // Only the newest link works.
    db.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    db.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) },
    }),
  ]);
  return { token, email: user.email };
}

/** Sets a new password and signs the user out everywhere. Single-use token. */
export async function resetPasswordWithToken(token: string, newPassword: string): Promise<Result<{ userId: string }>> {
  const passwordHash = await hashPassword(newPassword);
  const userId = await db.$transaction(async (tx) => {
    // Conditional update makes the token single-use even under concurrent requests.
    const claimed = await tx.passwordResetToken.updateMany({
      where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) return null;
    const row = await tx.passwordResetToken.findUniqueOrThrow({ where: { tokenHash: hashToken(token) } });
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId: row.userId } });
    return row.userId;
  });
  if (!userId) return fail({ form: "This reset link is invalid or has expired. Request a new one." });
  return { ok: true, value: { userId } };
}

/** Google users pick a username and give a date of birth before using the app. */
export async function completeOnboarding(
  userId: string,
  input: { username: string; dateOfBirth: string },
): Promise<Result<{ eligible: boolean }>> {
  const dob = parseDateOfBirth(input.dateOfBirth);
  if (!dob) return fail({ dateOfBirth: "Enter a valid date of birth." });
  const check = checkAgeEligibility(dob);
  if (!check.ok && check.reason !== "underage") return fail({ dateOfBirth: "Enter a valid date of birth." });

  if (!check.ok) {
    // Underage: lock the account out of the product and sign them out everywhere.
    // We do not keep the date of birth.
    await db.$transaction([
      db.user.update({ where: { id: userId }, data: { ageEligibilityStatus: "INELIGIBLE", dateOfBirth: null } }),
      db.session.deleteMany({ where: { userId } }),
    ]);
    return { ok: true, value: { eligible: false } };
  }

  if (await usernameTaken(input.username, userId)) return fail({ username: "That username is taken." });
  try {
    await db.user.update({
      where: { id: userId, ageEligibilityStatus: "PENDING" },
      data: { username: input.username, dateOfBirth: dob, ageEligibilityStatus: "ELIGIBLE" },
    });
  } catch (err) {
    if (isUniqueViolation(err)) return fail({ username: "That username is taken." });
    throw err;
  }
  return { ok: true, value: { eligible: true } };
}

export async function updateProfile(
  userId: string,
  input: { username: string; bio: string; profileVisibility: "PUBLIC" | "PRIVATE" },
): Promise<Result<null>> {
  if (await usernameTaken(input.username, userId)) return fail({ username: "That username is taken." });
  try {
    await db.user.update({
      where: { id: userId },
      data: { username: input.username, bio: input.bio || null, profileVisibility: input.profileVisibility },
    });
  } catch (err) {
    if (isUniqueViolation(err)) return fail({ username: "That username is taken." });
    throw err;
  }
  return { ok: true, value: null };
}

export type GoogleSignInResult =
  | { ok: true; userId: string; isNew: boolean }
  | { ok: false; reason: "invite_required" | "invite_invalid" | "unverified_email" | "banned" | "ineligible" };

/**
 * Finds or creates the user for a Google identity.
 * - Existing link -> sign in.
 * - Existing account with the same verified email -> link it. If that account's
 *   email was never verified, its password is cleared and sessions revoked, so
 *   someone who pre-registered the address cannot keep access.
 * - New user -> needs an invite during the beta, then goes to onboarding.
 */
export async function signInWithGoogle(
  profile: GoogleProfile,
  opts: { inviteOnly: boolean; inviteCode?: string },
): Promise<GoogleSignInResult> {
  if (!profile.email_verified) return { ok: false, reason: "unverified_email" };

  const linked = await db.oAuthAccount.findUnique({
    where: { provider_providerAccountId: { provider: "google", providerAccountId: profile.sub } },
    select: { user: { select: { id: true, accountStatus: true, ageEligibilityStatus: true } } },
  });
  if (linked) return checkUsable(linked.user, false);

  const byEmail = await db.user.findFirst({
    where: { email: { equals: profile.email, mode: "insensitive" } },
    select: { id: true, accountStatus: true, ageEligibilityStatus: true, emailVerifiedAt: true },
  });
  if (byEmail) {
    await db.$transaction(async (tx) => {
      if (!byEmail.emailVerifiedAt) {
        await tx.user.update({ where: { id: byEmail.id }, data: { passwordHash: null } });
        await tx.session.deleteMany({ where: { userId: byEmail.id } });
      }
      await tx.user.update({ where: { id: byEmail.id }, data: { emailVerifiedAt: new Date() } });
      await tx.oAuthAccount.create({ data: { provider: "google", providerAccountId: profile.sub, userId: byEmail.id } });
    });
    return checkUsable(byEmail, false);
  }

  if (opts.inviteOnly && !opts.inviteCode) return { ok: false, reason: "invite_required" };

  try {
    const user = await db.$transaction(async (tx) => {
      let inviteCodeId: string | null = null;
      if (opts.inviteCode) {
        inviteCodeId = await consumeInvite(tx, opts.inviteCode);
        if (!inviteCodeId) throw new InviteError();
      }
      return tx.user.create({
        data: {
          email: profile.email,
          emailVerifiedAt: new Date(),
          // Placeholder until onboarding; users pick their own name there.
          username: `user_${generateToken(6).replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toLowerCase()}`,
          ageEligibilityStatus: "PENDING",
          inviteCodeId,
          oauthAccounts: { create: { provider: "google", providerAccountId: profile.sub } },
        },
        select: { id: true },
      });
    });
    return { ok: true, userId: user.id, isNew: true };
  } catch (err) {
    if (err instanceof InviteError) return { ok: false, reason: "invite_invalid" };
    throw err;
  }
}

function checkUsable(
  user: { id: string; accountStatus: string; ageEligibilityStatus: string },
  isNew: boolean,
): GoogleSignInResult {
  if (user.accountStatus === "BANNED") return { ok: false, reason: "banned" };
  if (user.ageEligibilityStatus === "INELIGIBLE") return { ok: false, reason: "ineligible" };
  return { ok: true, userId: user.id, isNew };
}
