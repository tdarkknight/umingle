import { z } from "zod";

export const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "root", "support", "help", "moderator", "mod", "staff",
  "umingle", "system", "official", "security", "null", "undefined", "me", "settings",
  "api", "login", "register", "dashboard",
]);

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters.")
  .max(20, "Username must be at most 20 characters.")
  .regex(/^[a-zA-Z0-9_]+$/, "Use only letters, numbers and underscores.")
  .refine((v) => !RESERVED_USERNAMES.has(v.toLowerCase()), "That username is reserved.");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email is too long.")
  .pipe(z.email("Enter a valid email address."));

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .max(128, "Password must be at most 128 characters.")
  .refine((v) => /[a-zA-Z]/.test(v) && /[0-9]/.test(v), "Use at least one letter and one number.");

export const dateOfBirthSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth.");

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .max(64)
  .optional()
  .transform((v) => (v ? v : undefined));

export const registerSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  password: passwordSchema,
  dateOfBirth: dateOfBirthSchema,
  inviteCode: inviteCodeSchema,
  acceptGuidelines: z.literal("on", { error: "You must accept the community guidelines." }),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(128),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    token: z.string().min(20).max(200),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const onboardingSchema = z.object({
  username: usernameSchema,
  dateOfBirth: dateOfBirthSchema,
  acceptGuidelines: z.literal("on", { error: "You must accept the community guidelines." }),
});

export const profileSchema = z.object({
  username: usernameSchema,
  bio: z.string().trim().max(160, "Bio must be at most 160 characters.").optional().default(""),
  profileVisibility: z.enum(["PUBLIC", "PRIVATE"]),
});

/** Turns a ZodError into { field: firstMessage }. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
