"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import {
  fieldErrors,
  forgotPasswordSchema,
  loginSchema,
  onboardingSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validation/auth";
import { env } from "@/server/env";
import { rateLimit } from "@/server/rate-limit";
import { clientIp, userAgent } from "@/server/request";
import { createSession, destroySession } from "@/server/auth/session";
import { getCurrentUser } from "@/server/auth/current-user";
import {
  authenticateWithPassword,
  completeOnboarding,
  createPasswordResetToken,
  registerWithPassword,
  resetPasswordWithToken,
} from "@/server/services/accounts";
import { sendEmail } from "@/server/mail";
import { db } from "@/server/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { createGuest } from "@/server/services/guests";

const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";

function str(formData: FormData, key: string) {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    email: str(formData, "email"),
    username: str(formData, "username"),
    dateOfBirth: str(formData, "dateOfBirth"),
    inviteCode: str(formData, "inviteCode"),
  };
  const ip = await clientIp();
  if (!rateLimit(`register:${ip}`, 5, 15 * 60_000).ok) return { message: TOO_MANY, values };

  const parsed = registerSchema.safeParse({
    ...values,
    password: str(formData, "password"),
    acceptGuidelines: formData.get("acceptGuidelines") ?? undefined,
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const result = await registerWithPassword(parsed.data, { inviteOnly: env().INVITE_ONLY });
  if (!result.ok) return { errors: result.errors, values };

  await createSession(result.value.userId, await userAgent());
  redirect("/dashboard");
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const parsed = loginSchema.safeParse({ email: values.email, password: str(formData, "password") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const ip = await clientIp();
  const byIp = rateLimit(`login:ip:${ip}`, 20, 15 * 60_000);
  const byEmail = rateLimit(`login:email:${parsed.data.email}`, 8, 15 * 60_000);
  if (!byIp.ok || !byEmail.ok) return { message: TOO_MANY, values };

  const result = await authenticateWithPassword(parsed.data.email, parsed.data.password);
  if (!result.ok) {
    return {
      message: result.reason === "banned" ? "This account has been banned for violating the community guidelines." : "Email or password is incorrect.",
      values,
    };
  }
  await createSession(result.userId, await userAgent());
  redirect("/dashboard");
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const ip = await clientIp();
  if (!rateLimit(`forgot:${ip}`, 5, 15 * 60_000).ok || !rateLimit(`forgot:${parsed.data.email}`, 3, 60 * 60_000).ok) {
    return { message: TOO_MANY, values };
  }

  const reset = await createPasswordResetToken(parsed.data.email);
  if (reset) {
    const link = `${env().APP_URL}/reset-password?token=${encodeURIComponent(reset.token)}`;
    await sendEmail(
      reset.email,
      "Reset your UMingle password",
      `Someone asked to reset your UMingle password.\n\nReset it here (valid for 1 hour): ${link}\n\nIf this wasn't you, ignore this email.`,
    );
  }
  // Same answer either way, so this form can't be used to discover accounts.
  return { success: true, message: "If an account exists for that email, we've sent a reset link." };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse({
    token: str(formData, "token"),
    password: str(formData, "password"),
    confirmPassword: str(formData, "confirmPassword"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const ip = await clientIp();
  if (!rateLimit(`reset:${ip}`, 10, 15 * 60_000).ok) return { message: TOO_MANY };

  const result = await resetPasswordWithToken(parsed.data.token, parsed.data.password);
  if (!result.ok) return { message: result.errors.form };
  redirect("/login?reset=1");
}

export async function onboardingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.ageEligibilityStatus !== "PENDING") redirect("/dashboard");

  const values = { username: str(formData, "username"), dateOfBirth: str(formData, "dateOfBirth") };
  const parsed = onboardingSchema.safeParse({ ...values, acceptGuidelines: formData.get("acceptGuidelines") ?? undefined });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const result = await completeOnboarding(user.id, parsed.data);
  if (!result.ok) return { errors: result.errors, values };
  if (!result.value.eligible) {
    await destroySession();
    redirect("/ineligible");
  }
  redirect("/dashboard");
}

/** One-click guest access when GUEST_MODE=true. */
export async function guestStartAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!env().GUEST_MODE) return { message: "Guest access is turned off." };
  if (formData.get("confirmAdult") !== "on") {
    return { errors: { confirmAdult: "Please confirm you are 18+ and accept the guidelines." } };
  }
  const existing = await getCurrentUser();
  if (existing) redirect("/chat");
  if (!rateLimit(`guest:${await clientIp()}`, 10, 60 * 60 * 1000).ok) return { message: TOO_MANY };
  const guest = await createGuest(db as unknown as PrismaClient);
  await createSession(guest.id, await userAgent());
  redirect("/chat");
}
