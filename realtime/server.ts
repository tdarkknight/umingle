/**
 * UMingle realtime server: authentication, matchmaking queue, WebRTC
 * signaling relay and match lifecycle. Video/audio flow peer-to-peer between
 * browsers and never touch this server.
 */
import { createServer, type Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import type { PrismaClient } from "../src/generated/prisma/client";
import { verifyRealtimeToken } from "../src/lib/realtime/token";
import { equippedFor } from "../src/server/services/shop";
import { createChallengeCoordinator, type ChallengeOptions } from "./challenges";
import { checkAchievements, recordMatchParticipation, refreshMissions } from "../src/server/progression/missions";
import { MatchQueue, REPEAT_MATCH_COOLDOWN_MS, type QueueEntry } from "../src/lib/realtime/matchmaking";
import {
  REPORT_REASONS,
  type Ack,
  type ClientToServerEvents,
  type MatchEndReason,
  type PeerInfo,
  type PeerCosmetics,
  type ServerToClientEvents,
  type SessionErrorCode,
  type SignalPayload,
} from "../src/lib/realtime/protocol";

type SocketUser = { id: string; username: string; level: number; cosmetics: PeerCosmetics };
type SocketData = { user: SocketUser };
type IO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type ClientSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

type LiveMatch = {
  id: string;
  users: [SocketUser, SocketUser]; // [initiator, responder]
  connected: Set<string>;
  active: boolean;
  ended: boolean;
  graceTimers: Map<string, NodeJS.Timeout>;
  connectTimer?: NodeJS.Timeout;
};

export type RealtimeOptions = {
  db: PrismaClient;
  secret: string;
  corsOrigin: string | string[];
  /** How long a dropped user has to come back before the match ends. */
  reconnectGraceMs?: number;
  /** Max time from pairing to both sides reporting media flowing. */
  connectTimeoutMs?: number;
  repeatMatchCooldownMs?: number;
  /** queue:join calls allowed per user per minute. */
  joinsPerMinute?: number;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
  challenges?: ChallengeOptions;
};

const MAX_SDP_LENGTH = 20_000;
const MAX_ICE_LENGTH = 2_000;

export function createRealtimeServer(opts: RealtimeOptions, httpServer: HttpServer = createServer()) {
  const {
    db,
    secret,
    corsOrigin,
    reconnectGraceMs = 10_000,
    connectTimeoutMs = 30_000,
    repeatMatchCooldownMs = REPEAT_MATCH_COOLDOWN_MS,
    joinsPerMinute = 30,
    log = () => {},
  } = opts;

  const io: IO = new Server(httpServer, {
    cors: { origin: corsOrigin, credentials: false },
    maxHttpBufferSize: 64 * 1024,
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });

  // Background DB work started from events/timers. close() waits for it so a
  // shutdown never cuts a transaction in half.
  const inFlight = new Set<Promise<unknown>>();
  function track<T>(p: Promise<T>): Promise<T> {
    inFlight.add(p);
    void p.finally(() => inFlight.delete(p)).catch(() => {});
    return p;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tracked = <A extends any[]>(fn: (...args: A) => Promise<unknown>) => (...args: A) => void track(fn(...args));

  const queue = new MatchQueue(repeatMatchCooldownMs);
  const sockets = new Map<string, ClientSocket>(); // userId -> current socket
  const matches = new Map<string, LiveMatch>(); // matchId -> match
  const userMatch = new Map<string, string>(); // userId -> matchId
  const joinLog = new Map<string, number[]>(); // userId -> timestamps
  const challenges = createChallengeCoordinator(
    db,
    (userId, event, data) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (sockets.get(userId) as any)?.emit(event, data);
    },
    { log, onSettled: (ids) => void track(updateProgress(ids)), track, ...opts.challenges },
  );

  /** Recomputes missions + achievements and tells each user what they just earned. */
  async function updateProgress(userIds: readonly string[]) {
    for (const userId of userIds) {
      try {
        const missions = await refreshMissions(db, userId);
        const achievements = await checkAchievements(db, userId);
        if (missions.length || achievements.length) {
          sockets.get(userId)?.emit("progress:update", {
            missions: missions.map((m) => ({ title: m.title, coins: m.coins, xp: m.xp })),
            achievements,
            balance: missions.at(-1)?.balance ?? null,
          });
        }
      } catch (err) {
        log("progress update failed", { err: String(err) });
      }
    }
  }

  // ── Auth ───────────────────────────────────────────────────
  io.use(async (socket, next) => {
    const payload = verifyRealtimeToken(socket.handshake.auth?.token, secret);
    if (!payload) return next(new Error("UNAUTHORIZED"));
    try {
      const check = await loadUser(payload.sub);
      if (!check.ok) return next(new Error(check.code));
      socket.data.user = check.user;
      next();
    } catch (err) {
      log("auth error", { err: String(err) });
      next(new Error("UNAUTHORIZED"));
    }
  });

  async function loadUser(userId: string): Promise<{ ok: true; user: SocketUser } | { ok: false; code: SessionErrorCode }> {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, level: true, accountStatus: true, suspendedUntil: true, ageEligibilityStatus: true },
    });
    if (!user || user.accountStatus === "BANNED") return { ok: false, code: "UNAUTHORIZED" };
    if (user.ageEligibilityStatus !== "ELIGIBLE") return { ok: false, code: "INELIGIBLE" };
    if (user.accountStatus === "SUSPENDED" && (!user.suspendedUntil || user.suspendedUntil > new Date())) {
      return { ok: false, code: "SUSPENDED" };
    }
    const equipped = (await equippedFor(db, [user.id])).get(user.id);
    const cosmetics: PeerCosmetics = { avatar: equipped?.avatar ?? null, frame: equipped?.frame ?? null, nameEffect: equipped?.nameEffect ?? null };
    return { ok: true, user: { id: user.id, username: user.username, level: user.level, cosmetics } };
  }

  // ── Helpers ────────────────────────────────────────────────
  const peerOf = (m: LiveMatch, userId: string) => (m.users[0].id === userId ? m.users[1] : m.users[0]);
  const info = (u: SocketUser): PeerInfo => ({ username: u.username, level: u.level, cosmetics: u.cosmetics });
  const currentMatch = (userId: string, matchId: unknown) => {
    if (typeof matchId !== "string") return null;
    const id = userMatch.get(userId);
    if (id !== matchId) return null;
    const m = matches.get(id);
    return m && !m.ended ? m : null;
  };

  function rateLimitJoin(userId: string) {
    const now = Date.now();
    const recent = (joinLog.get(userId) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= joinsPerMinute) {
      joinLog.set(userId, recent);
      return false;
    }
    recent.push(now);
    joinLog.set(userId, recent);
    return true;
  }

  async function buildQueueEntry(userId: string): Promise<QueueEntry> {
    const since = new Date(Date.now() - repeatMatchCooldownMs);
    const [blocks, recent] = await Promise.all([
      db.block.findMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
        select: { blockerId: true, blockedId: true },
      }),
      db.match.findMany({
        where: { startedAt: { gte: since }, OR: [{ userOneId: userId }, { userTwoId: userId }] },
        select: { userOneId: true, userTwoId: true, startedAt: true },
      }),
    ]);
    const blocked = new Set(blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)));
    const recentPartners = new Map<string, number>();
    for (const m of recent) {
      const other = m.userOneId === userId ? m.userTwoId : m.userOneId;
      recentPartners.set(other, Math.max(recentPartners.get(other) ?? 0, m.startedAt.getTime()));
    }
    return { userId, joinedAt: Date.now(), blocked, recentPartners };
  }

  async function joinQueue(socket: ClientSocket): Promise<Ack> {
    const user = socket.data.user;
    if (userMatch.has(user.id)) return { ok: false, error: "IN_MATCH" };
    if (!rateLimitJoin(user.id)) return { ok: false, error: "RATE_LIMITED" };

    // Re-check status on every join so suspensions apply without reconnecting.
    const check = await loadUser(user.id);
    if (!check.ok) {
      socket.emit("session:error", { code: check.code, message: "You can't join matches right now." });
      return { ok: false, error: check.code };
    }
    socket.data.user = check.user;

    const entry = await buildQueueEntry(user.id);
    // The user may have left or disconnected while we were querying.
    if (sockets.get(user.id) !== socket || userMatch.has(user.id)) return { ok: false, error: "STALE" };

    const pair = queue.enqueue(entry, Date.now());
    if (!pair) {
      socket.emit("queue:waiting", { position: queue.position(user.id) ?? 1 });
      return { ok: true };
    }
    await startMatch(pair.a.userId, pair.b.userId);
    return { ok: true };
  }

  async function startMatch(initiatorId: string, responderId: string) {
    const sa = sockets.get(initiatorId);
    const sb = sockets.get(responderId);
    if (!sa || !sb) {
      // One of them vanished; put the other one back.
      const survivor = sa ?? sb;
      if (survivor) await joinQueue(survivor);
      return;
    }
    const a = sa.data.user;
    const b = sb.data.user;
    // Reserve both users before the async insert so no one else can grab them.
    userMatch.set(a.id, "pending");
    userMatch.set(b.id, "pending");
    let row;
    try {
      row = await db.match.create({ data: { userOneId: a.id, userTwoId: b.id }, select: { id: true } });
    } catch (err) {
      log("match create failed", { err: String(err) });
      userMatch.delete(a.id);
      userMatch.delete(b.id);
      sa.emit("session:error", { code: "RATE_LIMITED", message: "Matchmaking hiccup, please try again." });
      sb.emit("session:error", { code: "RATE_LIMITED", message: "Matchmaking hiccup, please try again." });
      return;
    }
    const match: LiveMatch = { id: row.id, users: [a, b], connected: new Set(), active: false, ended: false, graceTimers: new Map() };
    matches.set(match.id, match);
    userMatch.set(a.id, match.id);
    userMatch.set(b.id, match.id);
    match.connectTimer = setTimeout(() => void track(endMatch(match, "TIMEOUT", null)), connectTimeoutMs);

    // Sockets may have been swapped by a reconnect during the insert.
    sockets.get(a.id)?.emit("match:found", { matchId: match.id, peer: info(b), initiator: true });
    sockets.get(b.id)?.emit("match:found", { matchId: match.id, peer: info(a), initiator: false });
    log("match started", { matchId: match.id });
  }

  async function endMatch(match: LiveMatch, reason: MatchEndReason, endedById: string | null, peerReason?: MatchEndReason) {
    if (match.ended) return;
    match.ended = true;
    clearTimeout(match.connectTimer);
    for (const t of match.graceTimers.values()) clearTimeout(t);
    match.graceTimers.clear();
    for (const u of match.users) {
      if (userMatch.get(u.id) === match.id) userMatch.delete(u.id);
    }
    matches.delete(match.id);
    await challenges.stop(match.id);

    for (const u of match.users) {
      const byYou = u.id === endedById;
      // Reported users are not told they were reported (avoids retaliation).
      const shown = byYou ? reason : (peerReason ?? reason);
      sockets.get(u.id)?.emit("match:ended", { matchId: match.id, reason: shown, byYou });
    }
    try {
      await db.match.update({
        where: { id: match.id },
        data: { status: match.active ? "ENDED" : "ABORTED", endReason: reason, endedById, endedAt: new Date() },
      });
    } catch (err) {
      log("match end update failed", { err: String(err) });
    }
  }

  async function markConnected(match: LiveMatch, userId: string) {
    match.connected.add(userId);
    if (match.active || match.connected.size < 2) return;
    match.active = true;
    clearTimeout(match.connectTimer);
    challenges.start(match.id, [match.users[0].id, match.users[1].id]);
    try {
      await db.$transaction([
        db.match.update({ where: { id: match.id }, data: { status: "ACTIVE", connectedAt: new Date() } }),
        db.user.updateMany({ where: { id: { in: match.users.map((u) => u.id) } }, data: { totalMatches: { increment: 1 } } }),
      ]);
    } catch (err) {
      log("match activate failed", { err: String(err) });
      return;
    }
    const ids = match.users.map((u) => u.id);
    for (const id of ids) {
      await recordMatchParticipation(db, id, match.id).catch((err) => log("participation failed", { err: String(err) }));
    }
    await updateProgress(ids);
  }

  function validSignal(signal: unknown): signal is SignalPayload {
    if (!signal || typeof signal !== "object") return false;
    const s = signal as Record<string, unknown>;
    if (s.type === "offer" || s.type === "answer") return typeof s.sdp === "string" && s.sdp.length <= MAX_SDP_LENGTH;
    if (s.type === "ice") {
      const c = s.candidate as Record<string, unknown> | undefined;
      return (
        !!c &&
        typeof c.candidate === "string" &&
        c.candidate.length <= MAX_ICE_LENGTH &&
        (c.sdpMid === null || typeof c.sdpMid === "string") &&
        (c.sdpMLineIndex === null || typeof c.sdpMLineIndex === "number")
      );
    }
    return false;
  }

  async function blockUser(blockerId: string, blockedId: string) {
    await db.block.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      update: {},
      create: { blockerId, blockedId },
    });
    queue.addBlock(blockerId, blockedId);
  }

  const safeAck = (ack: unknown): ((res: Ack) => void) => (typeof ack === "function" ? (ack as (r: Ack) => void) : () => {});

  // ── Connections ────────────────────────────────────────────
  io.on("connection", (socket) => {
    const user = socket.data.user;

    const previous = sockets.get(user.id);
    if (previous && previous.id !== socket.id) {
      previous.emit("session:error", { code: "REPLACED", message: "UMingle was opened in another tab." });
      previous.disconnect(true);
    }
    sockets.set(user.id, socket);

    // Coming back into a live match?
    const liveId = userMatch.get(user.id);
    const live = liveId ? matches.get(liveId) : undefined;
    if (live && !live.ended) {
      const timer = live.graceTimers.get(user.id);
      if (timer) clearTimeout(timer);
      live.graceTimers.delete(user.id);
      live.connected.delete(user.id);
      const peer = peerOf(live, user.id);
      // The returning user always restarts negotiation with a fresh offer.
      socket.emit("match:resumed", { matchId: live.id, peer: info(peer), initiator: true });
      sockets.get(peer.id)?.emit("match:peer-resumed", { matchId: live.id, initiator: false });
      challenges.resync(live.id, user.id);
    }

    socket.on("queue:join", tracked(async (ack) => {
      const reply = safeAck(ack);
      try {
        reply(await joinQueue(socket));
      } catch (err) {
        log("join failed", { err: String(err) });
        reply({ ok: false, error: "SERVER_ERROR" });
      }
    }));

    socket.on("queue:leave", (ack) => {
      queue.remove(user.id);
      safeAck(ack)({ ok: true });
    });

    socket.on("match:signal", (data) => {
      const match = currentMatch(user.id, data?.matchId);
      if (!match || !validSignal(data.signal)) return;
      sockets.get(peerOf(match, user.id).id)?.emit("match:signal", { matchId: match.id, signal: data.signal });
    });

    socket.on("match:connected", (data) => {
      const match = currentMatch(user.id, data?.matchId);
      if (match) void track(markConnected(match, user.id));
    });

    socket.on("match:leave", tracked(async (data, ack) => {
      const reply = safeAck(ack);
      const match = currentMatch(user.id, data?.matchId);
      if (match) await endMatch(match, "SKIP", user.id);
      if (data?.requeue === true) {
        try {
          reply(await joinQueue(socket));
        } catch {
          reply({ ok: false, error: "SERVER_ERROR" });
        }
      } else {
        reply({ ok: true });
      }
    }));

    socket.on("match:report", tracked(async (data, ack) => {
      const reply = safeAck(ack);
      // Reports are allowed for the current match only, so nobody can mass-report strangers.
      const match = currentMatch(user.id, data?.matchId);
      if (!match) return reply({ ok: false, error: "NO_MATCH" });
      if (!REPORT_REASONS.includes(data.reason)) return reply({ ok: false, error: "BAD_REASON" });
      const details = typeof data.details === "string" ? data.details.trim().slice(0, 1000) || null : null;
      const peer = peerOf(match, user.id);
      try {
        await db.report.upsert({
          where: { reporterId_reportedUserId_matchId: { reporterId: user.id, reportedUserId: peer.id, matchId: match.id } },
          update: {},
          create: { reporterId: user.id, reportedUserId: peer.id, matchId: match.id, reason: data.reason, details },
        });
        await blockUser(user.id, peer.id);
      } catch (err) {
        log("report failed", { err: String(err) });
        return reply({ ok: false, error: "SERVER_ERROR" });
      }
      await endMatch(match, "REPORT", user.id, "SKIP");
      reply({ ok: true });
    }));

    socket.on("match:block", tracked(async (data, ack) => {
      const reply = safeAck(ack);
      const match = currentMatch(user.id, data?.matchId);
      if (!match) return reply({ ok: false, error: "NO_MATCH" });
      try {
        await blockUser(user.id, peerOf(match, user.id).id);
      } catch (err) {
        log("block failed", { err: String(err) });
        return reply({ ok: false, error: "SERVER_ERROR" });
      }
      await endMatch(match, "SKIP", user.id);
      reply({ ok: true });
    }));

    socket.on("challenge:respond", tracked(async (data, ack) => {
      const reply = safeAck(ack);
      const match = currentMatch(user.id, data?.matchId);
      if (!match || !match.active) return reply({ ok: false, error: "NO_MATCH" });
      try {
        reply(await challenges.respond(match.id, user.id, data.id, data.accept));
      } catch (err) {
        log("challenge respond failed", { err: String(err) });
        reply({ ok: false, error: "SERVER_ERROR" });
      }
    }));

    socket.on("challenge:report", tracked(async (data, ack) => {
      const reply = safeAck(ack);
      const match = currentMatch(user.id, data?.matchId);
      if (!match || !match.active) return reply({ ok: false, error: "NO_MATCH" });
      try {
        reply(await challenges.report(match.id, user.id, data.id, data.success));
      } catch (err) {
        log("challenge report failed", { err: String(err) });
        reply({ ok: false, error: "SERVER_ERROR" });
      }
    }));

    socket.on("disconnect", () => {
      if (sockets.get(user.id) !== socket) return; // replaced by a newer connection
      sockets.delete(user.id);
      queue.remove(user.id);
      const id = userMatch.get(user.id);
      const match = id ? matches.get(id) : undefined;
      if (!match || match.ended) return;
      match.connected.delete(user.id);
      const peer = peerOf(match, user.id);
      sockets.get(peer.id)?.emit("match:peer-reconnecting", { matchId: match.id, graceSeconds: Math.round(reconnectGraceMs / 1000) });
      match.graceTimers.set(
        user.id,
        setTimeout(() => void track(endMatch(match, "DISCONNECT", user.id)), reconnectGraceMs),
      );
    });
  });

  return {
    io,
    httpServer,
    /** For tests and health checks. */
    stats: () => ({ queued: queue.size, liveMatches: matches.size, sockets: sockets.size }),
    async close() {
      challenges.stopAll();
      while (inFlight.size) await Promise.allSettled([...inFlight]);
      for (const m of matches.values()) {
        clearTimeout(m.connectTimer);
        for (const t of m.graceTimers.values()) clearTimeout(t);
      }
      await new Promise<void>((resolve) => io.close(() => resolve()));
    },
  };
}

