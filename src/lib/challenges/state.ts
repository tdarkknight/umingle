/**
 * Pure state machine for one challenge inside one match.
 * No I/O, no timers: the realtime server feeds it events and the current
 * time, then persists/broadcasts whatever it returns. Easy to unit test.
 *
 * Lifecycle: PENDING → ACTIVE → COMPLETED
 *            PENDING → DECLINED | EXPIRED | CANCELLED
 *            ACTIVE  → CANCELLED (failed / match ended) | DISPUTED | EXPIRED
 *
 * Verification (never one person's word alone):
 *  - SHARED: both players must report success. Disagreement = DISPUTED.
 *  - SECRET: the assignee claims success, then the partner is told what the
 *    mission was and must confirm it happened. "No" = DISPUTED.
 *  - Nobody can report before a minimum time has passed since the start.
 */

export type ChallengeKind = "SHARED" | "SECRET";
export type Status = "PENDING" | "ACTIVE" | "COMPLETED" | "DECLINED" | "EXPIRED" | "CANCELLED" | "DISPUTED";
export const FINAL_STATUSES: ReadonlySet<Status> = new Set(["COMPLETED", "DECLINED", "EXPIRED", "CANCELLED", "DISPUTED"]);

/** Time to accept an offer. */
export const ACCEPT_WINDOW_MS = 25_000;
/** Extra time after the timer ends to report and verify. */
export const VERIFY_GRACE_MS = 45_000;
/** Minimum share of the duration that must pass before results count. */
export const MIN_SHARE_OF_DURATION = 0.5;
export const SECRET_MIN_MS = 10_000;

export type ChallengeState = {
  kind: ChallengeKind;
  users: readonly [string, string];
  /** SECRET only: the player who got the mission. */
  assigneeId: string | null;
  durationMs: number;
  status: Status;
  offeredAt: number;
  startedAt: number | null;
  accepted: readonly string[];
  /** SHARED: each player's report. SECRET: assignee's claim + partner's verdict. */
  results: Readonly<Record<string, boolean>>;
};

export type Outcome =
  | { ok: true; state: ChallengeState; changed: boolean }
  | { ok: false; error: "NOT_PARTICIPANT" | "NOT_PENDING" | "NOT_ACTIVE" | "TOO_EARLY" | "NOT_YOUR_TURN" | "ALREADY_ANSWERED" };

export function offer(input: {
  kind: ChallengeKind;
  users: readonly [string, string];
  assigneeId?: string | null;
  durationMs: number;
  now: number;
}): ChallengeState {
  if (input.kind === "SECRET" && (!input.assigneeId || !input.users.includes(input.assigneeId))) {
    throw new Error("SECRET challenges need an assignee from the match");
  }
  return {
    kind: input.kind,
    users: input.users,
    assigneeId: input.kind === "SECRET" ? input.assigneeId! : null,
    durationMs: input.durationMs,
    status: "PENDING",
    offeredAt: input.now,
    startedAt: null,
    accepted: [],
    results: {},
  };
}

export const partnerOf = (s: ChallengeState, userId: string) => (s.users[0] === userId ? s.users[1] : s.users[0]);

/** Who must accept before it starts. */
export function requiredAcceptors(s: ChallengeState): string[] {
  return s.kind === "SECRET" ? [s.assigneeId!] : [...s.users];
}

export function minReportAt(s: ChallengeState): number | null {
  if (s.startedAt === null) return null;
  const min = s.kind === "SECRET" ? Math.min(SECRET_MIN_MS, s.durationMs) : s.durationMs * MIN_SHARE_OF_DURATION;
  return s.startedAt + min;
}

export function endsAt(s: ChallengeState): number | null {
  return s.startedAt === null ? null : s.startedAt + s.durationMs;
}

export function deadline(s: ChallengeState): number {
  return s.status === "PENDING" ? s.offeredAt + ACCEPT_WINDOW_MS : (s.startedAt ?? s.offeredAt) + s.durationMs + VERIFY_GRACE_MS;
}

export function respond(s: ChallengeState, userId: string, accept: boolean, now: number): Outcome {
  if (!s.users.includes(userId)) return { ok: false, error: "NOT_PARTICIPANT" };
  if (s.status !== "PENDING") return { ok: false, error: "NOT_PENDING" };
  const required = requiredAcceptors(s);
  if (!required.includes(userId)) return { ok: false, error: "NOT_YOUR_TURN" };
  if (now >= deadline(s)) return { ok: true, state: { ...s, status: "EXPIRED" }, changed: true };
  if (!accept) return { ok: true, state: { ...s, status: "DECLINED" }, changed: true };
  if (s.accepted.includes(userId)) return { ok: true, state: s, changed: false };
  const accepted = [...s.accepted, userId];
  const allIn = required.every((u) => accepted.includes(u));
  return {
    ok: true,
    changed: true,
    state: allIn ? { ...s, accepted, status: "ACTIVE", startedAt: now } : { ...s, accepted },
  };
}

/**
 * A player reports a result.
 * SHARED: each player says whether they did it.
 * SECRET: the assignee claims (true/false); then the partner verifies.
 */
export function report(s: ChallengeState, userId: string, success: boolean, now: number): Outcome {
  if (!s.users.includes(userId)) return { ok: false, error: "NOT_PARTICIPANT" };
  if (s.status !== "ACTIVE") return { ok: false, error: "NOT_ACTIVE" };
  if (now >= deadline(s)) return { ok: true, state: { ...s, status: "EXPIRED" }, changed: true };
  if (now < (minReportAt(s) ?? Infinity)) return { ok: false, error: "TOO_EARLY" };
  if (userId in s.results) return { ok: false, error: "ALREADY_ANSWERED" };

  if (s.kind === "SECRET") {
    const assignee = s.assigneeId!;
    if (userId !== assignee && !(assignee in s.results)) return { ok: false, error: "NOT_YOUR_TURN" };
    const results = { ...s.results, [userId]: success };
    if (userId === assignee) {
      // Assignee gave up: done, no reward. Claimed success: wait for the partner.
      return { ok: true, changed: true, state: success ? { ...s, results } : { ...s, results, status: "CANCELLED" } };
    }
    return { ok: true, changed: true, state: { ...s, results, status: success ? "COMPLETED" : "DISPUTED" } };
  }

  const results = { ...s.results, [userId]: success };
  const [a, b] = s.users;
  if (!(a in results) || !(b in results)) return { ok: true, changed: true, state: { ...s, results } };
  const status: Status = results[a] && results[b] ? "COMPLETED" : !results[a] && !results[b] ? "CANCELLED" : "DISPUTED";
  return { ok: true, changed: true, state: { ...s, results, status } };
}

/** Called by a timer; moves a stale challenge to EXPIRED. */
export function tick(s: ChallengeState, now: number): ChallengeState {
  if (FINAL_STATUSES.has(s.status)) return s;
  return now >= deadline(s) ? { ...s, status: "EXPIRED" } : s;
}

export function cancel(s: ChallengeState): ChallengeState {
  return FINAL_STATUSES.has(s.status) ? s : { ...s, status: "CANCELLED" };
}

/** Who gets paid when COMPLETED. */
export function rewardedUsers(s: ChallengeState): string[] {
  if (s.status !== "COMPLETED") return [];
  return s.kind === "SECRET" ? [s.assigneeId!] : [...s.users];
}
