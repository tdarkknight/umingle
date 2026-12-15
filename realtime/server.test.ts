import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { db } from "@/server/db";
import { createRealtimeToken } from "@/lib/realtime/token";
import type { ClientToServerEvents, ServerToClientEvents } from "@/lib/realtime/protocol";
import type { PrismaClient } from "@/generated/prisma/client";
import { resetDatabase } from "../tests/db-helpers";
import { createRealtimeServer } from "./server";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
const SECRET = "test-secret-".padEnd(40, "x");

let server: ReturnType<typeof createRealtimeServer>;
let url: string;
const clients: Client[] = [];

async function makeUser(username: string, extra: Record<string, unknown> = {}) {
  return db.user.create({
    data: { email: `${username}@example.com`, username, ageEligibilityStatus: "ELIGIBLE", ...extra },
    select: { id: true },
  });
}

function client(userId: string, token = createRealtimeToken(userId, SECRET)): Client {
  const c: Client = connect(url, { auth: { token }, transports: ["websocket"], reconnection: false, forceNew: true });
  clients.push(c);
  return c;
}

const once = <E extends keyof ServerToClientEvents>(c: Client, event: E) =>
  new Promise<Parameters<ServerToClientEvents[E]>[0]>((resolve) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (c as any).once(event, (data: any) => resolve(data));
  });

const connected = (c: Client) => new Promise<void>((resolve, reject) => {
  c.once("connect", () => resolve());
  c.once("connect_error", (e) => reject(e));
});

const join = (c: Client) => new Promise<{ ok: boolean; error?: string }>((resolve) => c.emit("queue:join", resolve));

beforeEach(async () => {
  await resetDatabase();
  server = createRealtimeServer({
    db: db as unknown as PrismaClient,
    secret: SECRET,
    corsOrigin: "*",
    reconnectGraceMs: 300,
    connectTimeoutMs: 5_000,
  });
  await new Promise<void>((resolve) => server.httpServer.listen(0, resolve));
  url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const c of clients.splice(0)) c.disconnect();
  await server.close();
});

afterAll(async () => {
  await db.$disconnect();
});

describe("realtime server", () => {
  it("rejects bad tokens, banned, suspended and ineligible users", async () => {
    const bad = client("nobody", "garbage");
    await expect(connected(bad)).rejects.toThrow("UNAUTHORIZED");

    const banned = await makeUser("banned", { accountStatus: "BANNED" });
    await expect(connected(client(banned.id))).rejects.toThrow("UNAUTHORIZED");

    const suspended = await makeUser("suspended", { accountStatus: "SUSPENDED", suspendedUntil: new Date(Date.now() + 3600_000) });
    await expect(connected(client(suspended.id))).rejects.toThrow("SUSPENDED");

    const pending = await makeUser("pending", { ageEligibilityStatus: "PENDING" });
    await expect(connected(client(pending.id))).rejects.toThrow("INELIGIBLE");
  });

  it("pairs two users, relays signals only to the partner, and activates the match", async () => {
    const [ua, ub] = [await makeUser("alice"), await makeUser("bob")];
    const a = client(ua.id);
    const b = client(ub.id);
    await Promise.all([connected(a), connected(b)]);

    const waiting = once(a, "queue:waiting");
    expect(await join(a)).toEqual({ ok: true });
    expect((await waiting).position).toBe(1);

    const foundA = once(a, "match:found");
    const foundB = once(b, "match:found");
    await join(b);
    const [fa, fb] = await Promise.all([foundA, foundB]);
    expect(fa.matchId).toBe(fb.matchId);
    expect(fa.initiator).toBe(true);
    expect(fb.initiator).toBe(false);
    expect(fa.peer).toEqual({ username: "bob", level: 1 }); // no email or ids leak

    const got = once(b, "match:signal");
    a.emit("match:signal", { matchId: fa.matchId, signal: { type: "offer", sdp: "v=0 fake" } });
    expect((await got).signal).toEqual({ type: "offer", sdp: "v=0 fake" });

    a.emit("match:connected", { matchId: fa.matchId });
    b.emit("match:connected", { matchId: fa.matchId });
    await expect.poll(async () => (await db.match.findUnique({ where: { id: fa.matchId } }))?.status).toBe("ACTIVE");
    await expect.poll(async () => (await db.user.findUnique({ where: { id: ua.id } }))?.totalMatches).toBe(1);
  });

  it("Next ends the match for both and prevents an immediate rematch", async () => {
    const [ua, ub] = [await makeUser("alice"), await makeUser("bob")];
    const a = client(ua.id);
    const b = client(ub.id);
    await Promise.all([connected(a), connected(b)]);
    const found = once(a, "match:found");
    await join(a);
    await join(b);
    const { matchId } = await found;

    const endedB = once(b, "match:ended");
    const res = await new Promise((r) => a.emit("match:leave", { matchId, requeue: true }, r));
    expect(res).toEqual({ ok: true });
    expect(await endedB).toEqual({ matchId, reason: "SKIP", byYou: false });

    // Bob re-queues; the cooldown keeps them apart, so both just wait.
    expect(await join(b)).toEqual({ ok: true });
    expect(server.stats().liveMatches).toBe(0);
    expect(server.stats().queued).toBe(2);
    const row = await db.match.findUniqueOrThrow({ where: { id: matchId } });
    expect(row).toMatchObject({ status: "ABORTED", endReason: "SKIP", endedById: ua.id });
  });

  it("report ends the match, stores the report, blocks the user and hides the reason from them", async () => {
    const [ua, ub] = [await makeUser("alice"), await makeUser("bob")];
    const a = client(ua.id);
    const b = client(ub.id);
    await Promise.all([connected(a), connected(b)]);
    const found = once(a, "match:found");
    await join(a);
    await join(b);
    const { matchId } = await found;

    const endedB = once(b, "match:ended");
    const res = await new Promise((r) => a.emit("match:report", { matchId, reason: "HARASSMENT", details: "rude" }, r));
    expect(res).toEqual({ ok: true });
    expect((await endedB).reason).toBe("SKIP");
    expect(await db.report.count({ where: { reporterId: ua.id, reportedUserId: ub.id, reason: "HARASSMENT" } })).toBe(1);
    expect(await db.block.count({ where: { blockerId: ua.id, blockedId: ub.id } })).toBe(1);

    // Can't report outside your own current match.
    const again = await new Promise((r) => a.emit("match:report", { matchId, reason: "HARASSMENT" }, r));
    expect(again).toEqual({ ok: false, error: "NO_MATCH" });
  });

  it("never pairs blocked users even after the cooldown", async () => {
    const [ua, ub, uc] = [await makeUser("alice"), await makeUser("bob"), await makeUser("carol")];
    await db.block.create({ data: { blockerId: ub.id, blockedId: ua.id } });
    const [a, b, c] = [client(ua.id), client(ub.id), client(uc.id)];
    await Promise.all([connected(a), connected(b), connected(c)]);
    await join(a);
    await join(b);
    expect(server.stats().liveMatches).toBe(0);
    const foundC = once(c, "match:found");
    await join(c);
    expect((await foundC).peer.username).toBe("alice");
  });

  it("ignores signals for matches you are not in", async () => {
    const [ua, ub, uc] = [await makeUser("alice"), await makeUser("bob"), await makeUser("eve")];
    const [a, b, e] = [client(ua.id), client(ub.id), client(uc.id)];
    await Promise.all([connected(a), connected(b), connected(e)]);
    const found = once(a, "match:found");
    await join(a);
    await join(b);
    const { matchId } = await found;
    let leaked = false;
    b.on("match:signal", () => (leaked = true));
    e.emit("match:signal", { matchId, signal: { type: "offer", sdp: "evil" } });
    a.emit("match:signal", { matchId, signal: { type: "offer", sdp: "x".repeat(50_000) } }); // oversized
    await new Promise((r) => setTimeout(r, 150));
    expect(leaked).toBe(false);
  });

  it("gives a dropped user a grace period to come back, then ends the match", async () => {
    const [ua, ub] = [await makeUser("alice"), await makeUser("bob")];
    const a = client(ua.id);
    const b = client(ub.id);
    await Promise.all([connected(a), connected(b)]);
    const found = once(a, "match:found");
    await join(a);
    await join(b);
    const { matchId } = await found;

    // Drop and come back within the grace window.
    const reconnecting = once(b, "match:peer-reconnecting");
    a.disconnect();
    await reconnecting;
    const resumedPeer = once(b, "match:peer-resumed");
    const a2 = client(ua.id);
    const resumed = once(a2, "match:resumed");
    await connected(a2);
    expect(await resumed).toMatchObject({ matchId, initiator: true });
    expect(await resumedPeer).toMatchObject({ matchId, initiator: false });

    // Drop and stay away: match ends.
    const ended = once(b, "match:ended");
    a2.disconnect();
    expect(await ended).toMatchObject({ matchId, reason: "DISCONNECT", byYou: false });
  });

  it("a second tab replaces the first", async () => {
    const ua = await makeUser("alice");
    const first = client(ua.id);
    await connected(first);
    const err = once(first, "session:error");
    const second = client(ua.id);
    await connected(second);
    expect((await err).code).toBe("REPLACED");
  });

  it("rate limits rapid queue joins", async () => {
    await server.close();
    server = createRealtimeServer({ db: db as unknown as PrismaClient, secret: SECRET, corsOrigin: "*", joinsPerMinute: 3 });
    await new Promise<void>((resolve) => server.httpServer.listen(0, resolve));
    url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
    const ua = await makeUser("alice");
    const a = client(ua.id);
    await connected(a);
    for (let i = 0; i < 3; i++) expect((await join(a)).ok).toBe(true);
    expect(await join(a)).toEqual({ ok: false, error: "RATE_LIMITED" });
  });
});
