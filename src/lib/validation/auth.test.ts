import { describe, expect, it } from "vitest";
import { passwordSchema, registerSchema, usernameSchema, profileSchema } from "./auth";

describe("auth validation", () => {
  it("accepts good usernames and rejects bad ones", () => {
    expect(usernameSchema.safeParse("night_owl42").success).toBe(true);
    expect(usernameSchema.safeParse("ab").success).toBe(false);
    expect(usernameSchema.safeParse("has space").success).toBe(false);
    expect(usernameSchema.safeParse("Admin").success).toBe(false);
    expect(usernameSchema.safeParse("x".repeat(21)).success).toBe(false);
  });

  it("requires passwords with letters and numbers, 10+ chars", () => {
    expect(passwordSchema.safeParse("short1").success).toBe(false);
    expect(passwordSchema.safeParse("onlyletterss").success).toBe(false);
    expect(passwordSchema.safeParse("letters4nd5numbers").success).toBe(true);
  });

  it("normalises email and invite code, and requires guideline acceptance", () => {
    const base = { email: "  Foo@Example.COM ", username: "foo_bar", password: "goodpassw0rd", dateOfBirth: "1990-01-01", inviteCode: " um-beta-test " };
    const ok = registerSchema.safeParse({ ...base, acceptGuidelines: "on" });
    expect(ok.success && ok.data.email).toBe("foo@example.com");
    expect(ok.success && ok.data.inviteCode).toBe("UM-BETA-TEST");
    expect(registerSchema.safeParse(base).success).toBe(false);
  });

  it("limits bio length", () => {
    expect(profileSchema.safeParse({ username: "foo_bar", bio: "x".repeat(161), profileVisibility: "PUBLIC" }).success).toBe(false);
  });
});
