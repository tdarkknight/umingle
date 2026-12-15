/**
 * In-memory matchmaking queue. Pure logic, no I/O, so it is easy to test.
 *
 * Rules for pairing two waiting users:
 *  - never the same user
 *  - never if either has blocked the other
 *  - never if they were matched with each other within the repeat-match cooldown
 *
 * LIMITATION: one process only. To run several realtime servers, move the
 * queue to Redis (documented in docs/ARCHITECTURE.md).
 */

export type QueueEntry = {
  userId: string;
  joinedAt: number;
  /** Users this person blocked or was blocked by. */
  blocked: ReadonlySet<string>;
  /** userId -> last time they were matched with this person (ms). */
  recentPartners: ReadonlyMap<string, number>;
};

export const REPEAT_MATCH_COOLDOWN_MS = 10 * 60 * 1000;

/**
 * Cooldown from REPEAT_MATCH_COOLDOWN_SECONDS (0 turns it off, e.g. while
 * testing with only a few people online); default 10 minutes.
 */
export function cooldownFromEnv(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return REPEAT_MATCH_COOLDOWN_MS;
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error("REPEAT_MATCH_COOLDOWN_SECONDS must be a number >= 0");
  return Math.round(seconds * 1000);
}

export function canPair(a: QueueEntry, b: QueueEntry, now: number, cooldownMs = REPEAT_MATCH_COOLDOWN_MS): boolean {
  if (a.userId === b.userId) return false;
  if (a.blocked.has(b.userId) || b.blocked.has(a.userId)) return false;
  const lastA = a.recentPartners.get(b.userId);
  const lastB = b.recentPartners.get(a.userId);
  const last = Math.max(lastA ?? -Infinity, lastB ?? -Infinity);
  if (now - last < cooldownMs) return false;
  return true;
}

export class MatchQueue {
  private entries: QueueEntry[] = [];

  constructor(private readonly cooldownMs = REPEAT_MATCH_COOLDOWN_MS) {}

  get size() {
    return this.entries.length;
  }

  has(userId: string) {
    return this.entries.some((e) => e.userId === userId);
  }

  position(userId: string) {
    const i = this.entries.findIndex((e) => e.userId === userId);
    return i === -1 ? null : i + 1;
  }

  remove(userId: string) {
    const before = this.entries.length;
    this.entries = this.entries.filter((e) => e.userId !== userId);
    return this.entries.length !== before;
  }

  /**
   * Adds `entry` and, if someone compatible is waiting, removes both and
   * returns the pair (longest-waiting compatible partner first).
   * Re-joining replaces any previous entry for the same user.
   */
  enqueue(entry: QueueEntry, now: number): { a: QueueEntry; b: QueueEntry } | null {
    this.remove(entry.userId);
    const partnerIndex = this.entries.findIndex((other) => canPair(entry, other, now, this.cooldownMs));
    if (partnerIndex === -1) {
      this.entries.push(entry);
      return null;
    }
    const [partner] = this.entries.splice(partnerIndex, 1);
    return { a: partner!, b: entry };
  }

  /** Records a block made while someone is waiting, so they stop being paired. */
  addBlock(userId: string, blockedId: string) {
    this.entries = this.entries.map((e) => {
      if (e.userId === userId || e.userId === blockedId) {
        const other = e.userId === userId ? blockedId : userId;
        return { ...e, blocked: new Set([...e.blocked, other]) };
      }
      return e;
    });
  }
}
