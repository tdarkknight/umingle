import { Prisma } from "@/generated/prisma/client";

/** True for unique-constraint violations, including our raw LOWER() indexes. */
export function isUniqueViolation(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /unique constraint|23505|duplicate key/i.test(msg);
}

/** Which of our unique fields a violation was about, best effort. */
export function uniqueViolationField(err: unknown): "email" | "username" | null {
  const text = JSON.stringify(
    err instanceof Prisma.PrismaClientKnownRequestError ? err.meta ?? {} : {},
  ) + (err instanceof Error ? err.message : "");
  if (/username/i.test(text)) return "username";
  if (/email/i.test(text)) return "email";
  return null;
}
