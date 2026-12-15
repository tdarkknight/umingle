import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { hashToken } from "@/server/auth/tokens";
import { verifyPassword } from "@/server/auth/password";
import { resetDatabase } from "../../../tests/db-helpers";
import {
  authenticateWithPassword,
  completeOnboarding,
  createPasswordResetToken,
  registerWithPassword,
  resetPasswordWithToken,
  signInWithGoogle,
  updateProfile,
  UNDERAGE_MESSAGE,
} from "./accounts";

const adult = "1995-06-01";
const minor = `${new Date().getUTCFullYear() - 15}-01-01`;

async function invite(code = "UM-TEST-0001", maxUses = 1) {
  return db.inviteCode.create({ data: { code, maxUses } });
}

function input(over: Partial<Parameters<typeof registerWithPassword>[0]> = {}) {
  return { email: "alice@example.com", username: "alice", password: "s3cure-password", dateOfBirth: adult, inviteCode: "UM-TEST-0001", ...over };
}

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await db.$disconnect();
});

describe("registerWithPassword", () => {
  it("creates an eligible user and consumes the invite", async () => {
    await invite();
    const res = await registerWithPassword(input(), { inviteOnly: true });
    expect(res.ok).toBe(true);
    const user = await db.user.findUniqueOrThrow({ where: { email: "alice@example.com" } });
    expect(user.ageEligibilityStatus).toBe("ELIGIBLE");
    expect(user.coinBalance).toBe(0);
    expect(user.passwordHash).not.toContain("s3cure");
    expect((await db.inviteCode.findUniqueOrThrow({ where: { code: "UM-TEST-0001" } })).uses).toBe(1);
  });

  it("rejects under-18s without writing anything", async () => {
    await invite();
    const res = await registerWithPassword(input({ dateOfBirth: minor }), { inviteOnly: true });
    expect(res).toEqual({ ok: false, errors: { dateOfBirth: UNDERAGE_MESSAGE } });
    expect(await db.user.count()).toBe(0);
    expect((await db.inviteCode.findUniqueOrThrow({ where: { code: "UM-TEST-0001" } })).uses).toBe(0);
  });

  it("requires a valid invite in invite-only mode", async () => {
    expect((await registerWithPassword(input({ inviteCode: undefined }), { inviteOnly: true })).ok).toBe(false);
    const bad = await registerWithPassword(input({ inviteCode: "UM-NOPE-NOPE" }), { inviteOnly: true });
    expect(bad.ok === false && bad.errors.inviteCode).toBeTruthy();
    expect(await db.user.count()).toBe(0);
  });

  it("allows open sign-up when invite-only is off", async () => {
    const res = await registerWithPassword(input({ inviteCode: undefined }), { inviteOnly: false });
    expect(res.ok).toBe(true);
  });

  it("does not let two people race for the last invite use", async () => {
    await invite("UM-LAST-ONE0", 1);
    const results = await Promise.all([
      registerWithPassword(input({ email: "a@example.com", username: "user_a", inviteCode: "UM-LAST-ONE0" }), { inviteOnly: true }),
      registerWithPassword(input({ email: "b@example.com", username: "user_b", inviteCode: "UM-LAST-ONE0" }), { inviteOnly: true }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.user.count()).toBe(1);
  });

  it("rejects duplicate emails and usernames case-insensitively", async () => {
    await invite("UM-MULT-IUSE", 5);
    await registerWithPassword(input({ inviteCode: "UM-MULT-IUSE" }), { inviteOnly: true });
    const dupEmail = await registerWithPassword(input({ email: "ALICE@example.com", username: "other", inviteCode: "UM-MULT-IUSE" }), { inviteOnly: true });
    expect(dupEmail.ok === false && dupEmail.errors.email).toBeTruthy();
    const dupName = await registerWithPassword(input({ email: "x@example.com", username: "ALICE", inviteCode: "UM-MULT-IUSE" }), { inviteOnly: true });
    expect(dupName.ok === false && dupName.errors.username).toBeTruthy();
    // Failed attempts must not burn invite uses.
    expect((await db.inviteCode.findUniqueOrThrow({ where: { code: "UM-MULT-IUSE" } })).uses).toBe(1);
  });
});

describe("authenticateWithPassword", () => {
  beforeEach(async () => {
    await invite();
    await registerWithPassword(input(), { inviteOnly: true });
  });

  it("accepts the right password (email case-insensitive)", async () => {
    expect((await authenticateWithPassword("ALICE@example.com", "s3cure-password")).ok).toBe(true);
  });

  it("rejects wrong password and unknown email with the same reason", async () => {
    expect(await authenticateWithPassword("alice@example.com", "wrong-password1")).toEqual({ ok: false, reason: "invalid" });
    expect(await authenticateWithPassword("nobody@example.com", "s3cure-password")).toEqual({ ok: false, reason: "invalid" });
  });

  it("blocks banned accounts", async () => {
    await db.user.update({ where: { email: "alice@example.com" }, data: { accountStatus: "BANNED" } });
    expect(await authenticateWithPassword("alice@example.com", "s3cure-password")).toEqual({ ok: false, reason: "banned" });
  });
});

describe("password reset", () => {
  it("is single-use, revokes sessions and sets the new password", async () => {
    await invite();
    const reg = await registerWithPassword(input(), { inviteOnly: true });
    if (!reg.ok) throw new Error("setup failed");
    await db.session.create({ data: { tokenHash: "x", userId: reg.value.userId, expiresAt: new Date(Date.now() + 1e6) } });

    const reset = await createPasswordResetToken("alice@example.com");
    expect(reset).not.toBeNull();
    const stored = await db.passwordResetToken.findFirstOrThrow();
    expect(stored.tokenHash).toBe(hashToken(reset!.token));

    expect((await resetPasswordWithToken(reset!.token, "brand-new-pass1")).ok).toBe(true);
    expect((await resetPasswordWithToken(reset!.token, "another-pass22")).ok).toBe(false);
    expect(await db.session.count()).toBe(0);
    const user = await db.user.findUniqueOrThrow({ where: { id: reg.value.userId } });
    expect(await verifyPassword("brand-new-pass1", user.passwordHash!)).toBe(true);
  });

  it("returns null for unknown emails and rejects expired tokens", async () => {
    expect(await createPasswordResetToken("ghost@example.com")).toBeNull();
    await invite();
    await registerWithPassword(input(), { inviteOnly: true });
    const reset = await createPasswordResetToken("alice@example.com");
    await db.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await resetPasswordWithToken(reset!.token, "brand-new-pass1")).ok).toBe(false);
  });
});

describe("Google sign-in and onboarding", () => {
  const profile = { sub: "google-123", email: "gina@example.com", email_verified: true };

  it("needs an invite for new users during the beta", async () => {
    expect(await signInWithGoogle(profile, { inviteOnly: true })).toEqual({ ok: false, reason: "invite_required" });
  });

  it("creates a pending user, then onboarding makes them eligible", async () => {
    await invite();
    const res = await signInWithGoogle(profile, { inviteOnly: true, inviteCode: "UM-TEST-0001" });
    expect(res).toMatchObject({ ok: true, isNew: true });
    if (!res.ok) return;
    expect((await db.user.findUniqueOrThrow({ where: { id: res.userId } })).ageEligibilityStatus).toBe("PENDING");

    expect((await completeOnboarding(res.userId, { username: "gina", dateOfBirth: adult })).ok).toBe(true);
    const user = await db.user.findUniqueOrThrow({ where: { id: res.userId } });
    expect(user).toMatchObject({ username: "gina", ageEligibilityStatus: "ELIGIBLE" });

    // Second sign-in reuses the link.
    expect(await signInWithGoogle(profile, { inviteOnly: true })).toMatchObject({ ok: true, isNew: false, userId: res.userId });
  });

  it("locks out under-18s at onboarding and drops their birth date", async () => {
    await invite();
    const res = await signInWithGoogle(profile, { inviteOnly: true, inviteCode: "UM-TEST-0001" });
    if (!res.ok) throw new Error("setup failed");
    await db.session.create({ data: { tokenHash: "y", userId: res.userId, expiresAt: new Date(Date.now() + 1e6) } });
    expect(await completeOnboarding(res.userId, { username: "kiddo", dateOfBirth: minor })).toEqual({ ok: true, value: { eligible: false } });
    const user = await db.user.findUniqueOrThrow({ where: { id: res.userId } });
    expect(user).toMatchObject({ ageEligibilityStatus: "INELIGIBLE", dateOfBirth: null });
    expect(await db.session.count()).toBe(0);
    expect(await signInWithGoogle(profile, { inviteOnly: true })).toEqual({ ok: false, reason: "ineligible" });
  });

  it("refuses unverified Google emails", async () => {
    expect(await signInWithGoogle({ ...profile, email_verified: false }, { inviteOnly: false })).toEqual({ ok: false, reason: "unverified_email" });
  });

  it("links to an existing account and kills a squatter's password if the email was never verified", async () => {
    await invite();
    const reg = await registerWithPassword(input({ email: "gina@example.com", username: "squatter" }), { inviteOnly: true });
    if (!reg.ok) throw new Error("setup failed");
    const res = await signInWithGoogle(profile, { inviteOnly: true });
    expect(res).toMatchObject({ ok: true, userId: reg.value.userId });
    const user = await db.user.findUniqueOrThrow({ where: { id: reg.value.userId } });
    expect(user.passwordHash).toBeNull();
    expect(user.emailVerifiedAt).not.toBeNull();
  });
});

describe("updateProfile", () => {
  it("updates fields and protects usernames", async () => {
    await invite("UM-MULT-IUSE", 5);
    const a = await registerWithPassword(input({ inviteCode: "UM-MULT-IUSE" }), { inviteOnly: true });
    await registerWithPassword(input({ email: "bob@example.com", username: "bob", inviteCode: "UM-MULT-IUSE" }), { inviteOnly: true });
    if (!a.ok) throw new Error("setup failed");
    expect((await updateProfile(a.value.userId, { username: "Bob", bio: "", profileVisibility: "PUBLIC" })).ok).toBe(false);
    expect((await updateProfile(a.value.userId, { username: "Alice_2", bio: "hi", profileVisibility: "PRIVATE" })).ok).toBe(true);
    const user = await db.user.findUniqueOrThrow({ where: { id: a.value.userId } });
    expect(user).toMatchObject({ username: "Alice_2", bio: "hi", profileVisibility: "PRIVATE" });
  });
});
