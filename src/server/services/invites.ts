import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { generateInviteCode } from "@/server/auth/tokens";

type Tx = Prisma.TransactionClient;

/**
 * Atomically consumes one use of an invite code. The conditional UPDATE means
 * two people racing for the last use cannot both succeed.
 * Returns the invite id, or null if the code is unknown, used up or expired.
 */
export async function consumeInvite(tx: Tx, code: string): Promise<string | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "invite_codes"
       SET "uses" = "uses" + 1
     WHERE "code" = ${code.trim().toUpperCase()}
       AND "uses" < "max_uses"
       AND ("expires_at" IS NULL OR "expires_at" > NOW())
 RETURNING "id"`;
  return rows[0]?.id ?? null;
}

/** Read-only check, used to give a nice error before starting OAuth. */
export async function isInviteUsable(code: string): Promise<boolean> {
  const invite = await db.inviteCode.findUnique({ where: { code: code.trim().toUpperCase() } });
  if (!invite) return false;
  if (invite.uses >= invite.maxUses) return false;
  if (invite.expiresAt && invite.expiresAt <= new Date()) return false;
  return true;
}

export async function createInvite(opts: { createdById?: string; maxUses?: number; expiresAt?: Date } = {}) {
  return db.inviteCode.create({
    data: {
      code: generateInviteCode(),
      maxUses: opts.maxUses ?? 1,
      expiresAt: opts.expiresAt,
      createdById: opts.createdById,
    },
  });
}
