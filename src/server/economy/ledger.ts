/**
 * Coin + XP ledger. The ONLY place that changes coin balances or XP.
 *
 * Guarantees:
 *  - Idempotent: every grant has an idempotency key with a UNIQUE index, so a
 *    retried or duplicated request can never pay twice.
 *  - Serialized per user: the user row is locked (SELECT ... FOR UPDATE)
 *    inside the transaction, so concurrent grants/spends can't race.
 *  - Balance can't go negative (also a DB CHECK constraint).
 *
 * No `server-only` import: the realtime server (plain Node) uses this too.
 * Never import it from client components.
 */
import type { PrismaClient, Prisma } from "../../generated/prisma/client";
import type { CoinTransactionType, XpSource } from "../../generated/prisma/enums";
import { levelFromXp } from "../../lib/progression";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

/** Max coins a user can earn from challenges per UTC day. */
export const DAILY_CHALLENGE_COIN_CAP = 600;
/** Max rewarded challenges between the same two people per UTC day. */
export const DAILY_PAIR_REWARD_CAP = 3;

export function startOfUtcDay(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export type GrantInput = {
  userId: string;
  coins: number;
  xp: number;
  coinType: CoinTransactionType;
  xpSource: XpSource;
  referenceId: string;
  /** Unique per grant, e.g. `challenge:<matchChallengeId>:<userId>`. */
  idempotencyKey: string;
};

export type GrantResult = {
  /** false when this key was already processed (nothing changed this time). */
  applied: boolean;
  coins: number;
  xp: number;
  balance: number;
  totalXp: number;
  level: number;
  leveledUp: boolean;
};

async function lockUser(tx: Tx, userId: string) {
  const rows = await tx.$queryRaw<{ coin_balance: number; xp: number; level: number }[]>`
    SELECT "coin_balance", "xp", "level" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
  if (!rows[0]) throw new Error("User not found");
  return rows[0];
}

/** Grants coins and/or XP inside an existing transaction. */
export async function grantInTx(tx: Tx, input: GrantInput, extraUserUpdate: Prisma.UserUpdateInput = {}): Promise<GrantResult> {
  if (!Number.isInteger(input.coins) || input.coins < 0) throw new RangeError("coins must be a non-negative integer");
  if (!Number.isInteger(input.xp) || input.xp < 0) throw new RangeError("xp must be a non-negative integer");

  const user = await lockUser(tx, input.userId);

  // Idempotency check after taking the lock, so two concurrent calls with the
  // same key serialize and the second one sees the first one's rows.
  const [existingCoin, existingXp] = await Promise.all([
    tx.coinTransaction.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { amount: true } }),
    tx.xpEvent.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { amount: true } }),
  ]);
  if (existingCoin || existingXp) {
    return {
      applied: false,
      coins: existingCoin?.amount ?? 0,
      xp: existingXp?.amount ?? 0,
      balance: user.coin_balance,
      totalXp: user.xp,
      level: user.level,
      leveledUp: false,
    };
  }

  const balance = user.coin_balance + input.coins;
  const totalXp = user.xp + input.xp;
  const level = levelFromXp(totalXp).level;

  if (input.coins > 0) {
    await tx.coinTransaction.create({
      data: {
        userId: input.userId,
        amount: input.coins,
        balanceAfter: balance,
        transactionType: input.coinType,
        referenceId: input.referenceId,
        idempotencyKey: input.idempotencyKey,
      },
    });
  }
  if (input.xp > 0) {
    await tx.xpEvent.create({
      data: {
        userId: input.userId,
        amount: input.xp,
        source: input.xpSource,
        referenceId: input.referenceId,
        idempotencyKey: input.idempotencyKey,
      },
    });
  }
  await tx.user.update({
    where: { id: input.userId },
    data: { coinBalance: balance, xp: totalXp, level, ...extraUserUpdate },
  });
  return { applied: true, coins: input.coins, xp: input.xp, balance, totalXp, level, leveledUp: level > user.level };
}

export function grant(db: Db, input: GrantInput, extraUserUpdate: Prisma.UserUpdateInput = {}) {
  return db.$transaction((tx) => grantInTx(tx, input, extraUserUpdate));
}

/** Coins already earned from challenges today (UTC). */
export async function challengeCoinsToday(tx: Tx, userId: string, now = new Date()) {
  const agg = await tx.coinTransaction.aggregate({
    where: { userId, transactionType: "CHALLENGE_REWARD", createdAt: { gte: startOfUtcDay(now) } },
    _sum: { amount: true },
  });
  return agg._sum.amount ?? 0;
}

/** Rewarded challenges completed today between these two users (UTC). */
export async function pairRewardsToday(tx: Tx, a: string, b: string, now = new Date()) {
  return tx.matchChallenge.count({
    where: {
      status: "COMPLETED",
      completedAt: { gte: startOfUtcDay(now) },
      match: {
        OR: [
          { userOneId: a, userTwoId: b },
          { userOneId: b, userTwoId: a },
        ],
      },
    },
  });
}

export type ChallengeRewardOutcome = GrantResult & { capped: "daily" | "pair" | null };

/**
 * Pays a completed challenge to one user, applying anti-farming caps:
 * - daily coin cap (XP still granted, it has no cash-like value)
 * - per-pair daily cap (no coins or XP once the same two people have
 *   completed DAILY_PAIR_REWARD_CAP challenges today)
 * Must be called in the same transaction that marks the challenge COMPLETED.
 */
export async function payChallengeReward(
  tx: Tx,
  opts: { userId: string; partnerId: string; matchChallengeId: string; coins: number; xp: number; now?: Date },
): Promise<ChallengeRewardOutcome> {
  const now = opts.now ?? new Date();
  // The current challenge is already COMPLETED in this tx, so it counts itself.
  const pairCount = await pairRewardsToday(tx, opts.userId, opts.partnerId, now);
  const key = `challenge:${opts.matchChallengeId}:${opts.userId}`;
  const base = { userId: opts.userId, coinType: "CHALLENGE_REWARD" as const, xpSource: "CHALLENGE" as const, referenceId: opts.matchChallengeId, idempotencyKey: key };

  if (pairCount > DAILY_PAIR_REWARD_CAP) {
    const r = await grantInTx(tx, { ...base, coins: 0, xp: 0 }, { totalChallengesCompleted: { increment: 1 } });
    return { ...r, capped: "pair" };
  }
  const earned = await challengeCoinsToday(tx, opts.userId, now);
  const room = Math.max(0, DAILY_CHALLENGE_COIN_CAP - earned);
  const coins = Math.min(opts.coins, room);
  const r = await grantInTx(tx, { ...base, coins, xp: opts.xp }, { totalChallengesCompleted: { increment: 1 } });
  return { ...r, capped: coins < opts.coins ? "daily" : null };
}

export class InsufficientFundsError extends Error {
  constructor(public readonly balance: number, public readonly price: number) {
    super("Insufficient coins");
  }
}

/**
 * Debits coins inside an existing transaction. Locks the user row, refuses to
 * go below zero, idempotent by key. Returns the new balance.
 */
export async function spendInTx(
  tx: Tx,
  input: { userId: string; amount: number; type: CoinTransactionType; referenceId: string; idempotencyKey: string },
): Promise<{ applied: boolean; balance: number }> {
  if (!Number.isInteger(input.amount) || input.amount < 0) throw new RangeError("amount must be a non-negative integer");
  const user = await lockUser(tx, input.userId);
  const existing = await tx.coinTransaction.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { id: true } });
  if (existing) return { applied: false, balance: user.coin_balance };
  if (input.amount === 0) return { applied: true, balance: user.coin_balance };
  if (user.coin_balance < input.amount) throw new InsufficientFundsError(user.coin_balance, input.amount);
  const balance = user.coin_balance - input.amount;
  await tx.coinTransaction.create({
    data: {
      userId: input.userId,
      amount: -input.amount,
      balanceAfter: balance,
      transactionType: input.type,
      referenceId: input.referenceId,
      idempotencyKey: input.idempotencyKey,
    },
  });
  await tx.user.update({ where: { id: input.userId }, data: { coinBalance: balance } });
  return { applied: true, balance };
}
