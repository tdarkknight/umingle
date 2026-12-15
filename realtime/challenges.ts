/**
 * Runs challenges inside live matches: picks one, offers it, tracks accepts,
 * timers and results, persists every step to match_challenges and pays
 * rewards through the ledger. All decisions are server-side.
 */
import type { PrismaClient } from "../src/generated/prisma/client";
import {
  ACCEPT_WINDOW_MS,
  FINAL_STATUSES,
  cancel,
  deadline,
  endsAt,
  minReportAt,
  offer,
  partnerOf,
  report,
  respond,
  rewardedUsers,
  tick,
  type ChallengeState,
} from "../src/lib/challenges/state";
import { promptsFor, type PlayerPrompts } from "../src/lib/challenges/prompts";
import { payChallengeReward } from "../src/server/economy/ledger";
import type { Ack, ChallengeFinalStatus, ChallengeReward, ChallengeView, ServerToClientEvents } from "../src/lib/realtime/protocol";

type Catalog = {
  id: string;
  slug: string;
  title: string;
  description: string;
  challengeType: "SHARED" | "SECRET";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  rewardCoins: number;
  rewardXp: number;
  durationSeconds: number;
};

type Running = {
  id: string; // match_challenges.id
  catalog: Catalog;
  state: ChallengeState;
  prompts: PlayerPrompts;
  timer?: NodeJS.Timeout;
};

type MatchChallenges = {
  matchId: string;
  users: readonly [string, string];
  offered: Set<string>; // catalog ids used in this match
  count: number;
  current: Running | null;
  nextTimer?: NodeJS.Timeout;
  closed: boolean;
};

type Send = <E extends keyof ServerToClientEvents>(userId: string, event: E, data: Parameters<ServerToClientEvents[E]>[0]) => void;

export type ChallengeOptions = {
  firstOfferDelayMs?: number;
  nextOfferDelayMs?: number;
  maxPerMatch?: number;
  now?: () => number;
  rand?: () => number;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
  /** Called after a challenge settles (missions/achievements refresh). */
  onSettled?: (userIds: readonly string[]) => void;
  /** Registers background work so the server can wait for it on shutdown. */
  track?: <T>(p: Promise<T>) => Promise<T>;
};

export function createChallengeCoordinator(db: PrismaClient, send: Send, opts: ChallengeOptions = {}) {
  const {
    firstOfferDelayMs = 4_000,
    nextOfferDelayMs = 8_000,
    maxPerMatch = 5,
    now = Date.now,
    rand = Math.random,
    log = () => {},
    onSettled = () => {},
    track = <T,>(p: Promise<T>) => p,
  } = opts;
  const matches = new Map<string, MatchChallenges>();

  function view(m: MatchChallenges, r: Running, userId: string): ChallengeView | null {
    const s = r.state;
    if (FINAL_STATUSES.has(s.status)) return null;
    const partner = partnerOf(s, userId);
    const awaitingVerification = s.kind === "SECRET" && s.assigneeId! in s.results;
    let role: ChallengeView["role"] = "player";
    if (s.kind === "SECRET") {
      if (userId === s.assigneeId) role = "assignee";
      else if (awaitingVerification) role = "verifier";
      else return null; // the partner must not see a secret mission
    }
    const prompt = r.prompts.byUser?.[userId] ?? r.prompts.shared;
    return {
      id: r.id,
      title: role === "verifier" ? "Secret mission check" : r.catalog.title,
      description: role === "verifier" ? "Your partner had a secret mission." : r.catalog.description,
      kind: s.kind,
      difficulty: r.catalog.difficulty,
      rewardCoins: r.catalog.rewardCoins,
      rewardXp: r.catalog.rewardXp,
      durationSeconds: r.catalog.durationSeconds,
      status: s.status as "PENDING" | "ACTIVE",
      role,
      prompt: role === "verifier" ? undefined : prompt,
      deadline: deadline(s),
      startedAt: s.startedAt ?? undefined,
      endsAt: endsAt(s) ?? undefined,
      canReportAt: minReportAt(s) ?? undefined,
      youAccepted: s.accepted.includes(userId),
      partnerAccepted: s.accepted.includes(partner),
      youReported: userId in s.results,
      partnerReported: partner in s.results,
      awaitingVerification,
      verifyQuestion:
        role === "verifier" ? `Their mission was to ${r.prompts.reveal ?? r.catalog.description.toLowerCase()}. Did they pull it off?` : undefined,
    };
  }

  function broadcast(m: MatchChallenges) {
    const r = m.current;
    for (const u of m.users) {
      send(u, "challenge:state", { matchId: m.matchId, view: r ? view(m, r, u) : null, serverNow: now() });
    }
  }

  function armTimer(m: MatchChallenges, r: Running) {
    clearTimeout(r.timer);
    if (FINAL_STATUSES.has(r.state.status)) return;
    const wait = Math.max(0, deadline(r.state) - now()) + 50;
    r.timer = setTimeout(() => {
      if (m.current !== r) return;
      const next = tick(r.state, now());
      if (next !== r.state) void track(applyState(m, r, next)).catch((err) => log("challenge tick failed", { err: String(err) }));
      else armTimer(m, r);
    }, wait);
  }

  async function pickChallenge(m: MatchChallenges): Promise<Catalog | null> {
    const wantType = m.count % 2 === 0 ? "SHARED" : "SECRET";
    const all = await db.challenge.findMany({
      where: { isActive: true, id: { notIn: [...m.offered] } },
      select: { id: true, slug: true, title: true, description: true, challengeType: true, difficulty: true, rewardCoins: true, rewardXp: true, durationSeconds: true },
    });
    if (all.length === 0) return null;
    const preferred = all.filter((c) => c.challengeType === wantType);
    const pool = preferred.length ? preferred : all;
    return pool[Math.floor(rand() * pool.length)]!;
  }

  async function offerNext(m: MatchChallenges) {
    if (m.closed || m.current || m.count >= maxPerMatch) return;
    const catalog = await pickChallenge(m);
    if (!catalog || m.closed || m.current) return;
    const assigneeId = catalog.challengeType === "SECRET" ? m.users[Math.floor(rand() * 2)]! : null;
    const row = await db.matchChallenge.create({
      data: {
        matchId: m.matchId,
        challengeId: catalog.id,
        secretAssigneeId: assigneeId,
        expiresAt: new Date(now() + ACCEPT_WINDOW_MS),
      },
      select: { id: true },
    });
    if (m.closed) {
      await db.matchChallenge.update({ where: { id: row.id }, data: { status: "CANCELLED" } }).catch(() => {});
      return;
    }
    const state = offer({ kind: catalog.challengeType, users: m.users, assigneeId, durationMs: catalog.durationSeconds * 1000, now: now() });
    const r: Running = { id: row.id, catalog, state, prompts: promptsFor(catalog.slug, m.users, assigneeId, rand) };
    m.offered.add(catalog.id);
    m.count++;
    m.current = r;
    armTimer(m, r);
    broadcast(m);
    log("challenge offered", { matchId: m.matchId, slug: catalog.slug });
  }

  function scheduleNext(m: MatchChallenges, delay: number) {
    clearTimeout(m.nextTimer);
    if (m.closed || m.count >= maxPerMatch) return;
    m.nextTimer = setTimeout(() => void track(offerNext(m)).catch((err) => log("offer failed", { err: String(err) })), delay);
  }

  /** Persists a new state; on a final state, settles rewards and moves on. */
  async function applyState(m: MatchChallenges, r: Running, next: ChallengeState) {
    const prev = r.state;
    r.state = next;
    const [u1, u2] = m.users;
    const base = {
      acceptedByUserOne: next.accepted.includes(u1),
      acceptedByUserTwo: next.accepted.includes(u2),
      confirmedByUserOne: next.results[u1] === true,
      confirmedByUserTwo: next.results[u2] === true,
    };

    if (!FINAL_STATUSES.has(next.status)) {
      const started = prev.status === "PENDING" && next.status === "ACTIVE";
      await db.matchChallenge.update({
        where: { id: r.id },
        data: {
          ...base,
          ...(started ? { status: "ACTIVE", startedAt: new Date(next.startedAt!), expiresAt: new Date(deadline(next)) } : {}),
        },
      });
      armTimer(m, r);
      broadcast(m);
      return;
    }

    // Final state.
    clearTimeout(r.timer);
    m.current = null;
    const status = next.status as ChallengeFinalStatus;
    const rewards = new Map<string, ChallengeReward>();
    try {
      await db.$transaction(async (tx) => {
        // Conditional update: only one path can ever settle this challenge.
        const settled = await tx.matchChallenge.updateMany({
          where: { id: r.id, status: { in: ["PENDING", "ACTIVE"] } },
          data: { ...base, status, completedAt: status === "COMPLETED" ? new Date(now()) : null },
        });
        if (settled.count !== 1) return;
        for (const userId of rewardedUsers(next)) {
          const out = await payChallengeReward(tx, {
            userId,
            partnerId: partnerOf(next, userId),
            matchChallengeId: r.id,
            coins: r.catalog.rewardCoins,
            xp: r.catalog.rewardXp,
            now: new Date(now()),
          });
          rewards.set(userId, { coins: out.coins, xp: out.xp, balance: out.balance, level: out.level, leveledUp: out.leveledUp, capped: out.capped });
        }
      });
    } catch (err) {
      log("challenge settle failed", { err: String(err), id: r.id });
    }
    for (const u of m.users) {
      // A secret mission that was never revealed stays secret from the partner.
      const hidden = next.kind === "SECRET" && u !== next.assigneeId && !(u in next.results);
      if (!hidden) send(u, "challenge:result", { matchId: m.matchId, id: r.id, title: r.catalog.title, status, reward: rewards.get(u) ?? null });
    }
    broadcast(m);
    log("challenge settled", { matchId: m.matchId, status });
    if (status === "COMPLETED") onSettled(m.users);
    scheduleNext(m, nextOfferDelayMs);
  }

  function find(matchId: string, userId: string, id: unknown) {
    const m = matches.get(matchId);
    if (!m || m.closed || !m.users.includes(userId)) return null;
    const r = m.current;
    if (!r || r.id !== id) return null;
    return { m, r };
  }

  return {
    /** Video is connected on both sides: start offering challenges. */
    start(matchId: string, users: readonly [string, string]) {
      if (matches.has(matchId)) return;
      const m: MatchChallenges = { matchId, users, offered: new Set(), count: 0, current: null, closed: false };
      matches.set(matchId, m);
      scheduleNext(m, firstOfferDelayMs);
    },

    /** Re-sends the current view, e.g. after a reconnect. */
    resync(matchId: string, userId: string) {
      const m = matches.get(matchId);
      if (!m) return;
      send(userId, "challenge:state", { matchId, view: m.current ? view(m, m.current, userId) : null, serverNow: now() });
    },

    async respond(matchId: string, userId: string, id: unknown, accept: unknown): Promise<Ack> {
      const f = find(matchId, userId, id);
      if (!f) return { ok: false, error: "NO_CHALLENGE" };
      const out = respond(f.r.state, userId, accept === true, now());
      if (!out.ok) return { ok: false, error: out.error };
      if (out.changed) await applyState(f.m, f.r, out.state);
      return { ok: true };
    },

    async report(matchId: string, userId: string, id: unknown, success: unknown): Promise<Ack> {
      const f = find(matchId, userId, id);
      if (!f) return { ok: false, error: "NO_CHALLENGE" };
      const out = report(f.r.state, userId, success === true, now());
      if (!out.ok) return { ok: false, error: out.error };
      if (out.changed) await applyState(f.m, f.r, out.state);
      return { ok: true };
    },

    /** Match over: cancel whatever is running, no rewards. */
    async stop(matchId: string) {
      const m = matches.get(matchId);
      if (!m) return;
      m.closed = true;
      matches.delete(matchId);
      clearTimeout(m.nextTimer);
      const r = m.current;
      if (r) {
        clearTimeout(r.timer);
        m.current = null;
        r.state = cancel(r.state);
        await db.matchChallenge
          .updateMany({ where: { id: r.id, status: { in: ["PENDING", "ACTIVE"] } }, data: { status: "CANCELLED" } })
          .catch((err) => log("challenge cancel failed", { err: String(err) }));
      }
    },

    stopAll() {
      for (const m of matches.values()) {
        m.closed = true;
        clearTimeout(m.nextTimer);
        if (m.current) clearTimeout(m.current.timer);
      }
      matches.clear();
    },
  };
}
