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

async function startServer(extra: Partial<Parameters<typeof createRealtimeServer>[0]> = {}) {
  server = createRealtimeServer({
    db: db as unknown as PrismaClient,
    secret: SECRET,
    corsOrigin: "*",
    reconnectGraceMs: 300,
    connectTimeoutMs: 5_000,
    ...extra,
  });
  await new Promise<void>((resolve) => server.httpServer.listen(0, resolve));
  url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
}

beforeEach(async () => {
  await resetDatabase();
  await startServer();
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
    // Bob has an equipped avatar: his partner should see it.
    const fox = await db.cosmeticItem.create({
      data: { slug: "avatar-fox", name: "Fox", description: "d", category: "AVATAR", rarity: "COMMON", price: 0, assetUrl: "/x.svg" },
    });
    await db.userInventory.create({ data: { userId: ub.id, cosmeticItemId: fox.id, equippedAt: new Date() } });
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
    // No email or ids leak; only public cosmetics.
    expect(fa.peer).toEqual({ username: "bob", level: 1, cosmetics: { avatar: "avatar-fox", frame: null, nameEffect: null } });
    expect(fb.peer).toEqual({ username: "alice", level: 1, cosmetics: { avatar: null, frame: null, nameEffect: null } });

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
    await startServer({ joinsPerMinute: 3 });
    const ua = await makeUser("alice");
    const a = client(ua.id);
    await connected(a);
    for (let i = 0; i < 3; i++) expect((await join(a)).ok).toBe(true);
    expect(await join(a)).toEqual({ ok: false, error: "RATE_LIMITED" });
  });
});

describe("challenges in a match", () => {
  async function seedCatalog() {
    await db.challenge.createMany({
      data: [
        { slug: "dont-laugh", title: "Don't Laugh", description: "No laughing", challengeType: "SHARED", difficulty: "EASY", rewardCoins: 15, rewardXp: 20, durationSeconds: 1 },
        { slug: "secret-say-word", title: "Say the Word", description: "Get them to say it", challengeType: "SECRET", difficulty: "MEDIUM", rewardCoins: 45, rewardXp: 55, durationSeconds: 1 },
      ],
    });
  }

  async function activePair() {
    const [ua, ub] = [await makeUser("alice"), await makeUser("bob")];
    const a = client(ua.id);
    const b = client(ub.id);
    await Promise.all([connected(a), connected(b)]);
    const found = once(a, "match:found");
    await join(a);
    await join(b);
    const { matchId } = await found;
    a.emit("match:connected", { matchId });
    b.emit("match:connected", { matchId });
    return { ua, ub, a, b, matchId };
  }

  const nextView = (c: Client) =>
    new Promise<NonNullable<Parameters<ServerToClientEvents["challenge:state"]>[0]["view"]>>((resolve) => {
      const h = (d: Parameters<ServerToClientEvents["challenge:state"]>[0]) => {
        if (d.view) {
          c.off("challenge:state", h);
          resolve(d.view);
        }
      };
      c.on("challenge:state", h);
    });

  const call = <T,>(fn: (cb: (r: T) => void) => void) => new Promise<T>((resolve) => fn(resolve));

  it("runs a shared challenge end to end and pays both players exactly once", async () => {
    await server.close();
    await startServer({ challenges: { firstOfferDelayMs: 10, nextOfferDelayMs: 60_000, rand: () => 0 } });
    await seedCatalog();
    const { ua, ub, a, b, matchId } = await activePair();

    const [va, vb] = await Promise.all([nextView(a), nextView(b)]);
    expect(va).toMatchObject({ title: "Don't Laugh", status: "PENDING", role: "player", kind: "SHARED" });
    expect(vb.id).toBe(va.id);

    // Reporting before it starts is refused.
    expect(await call((cb) => a.emit("challenge:report", { matchId, id: va.id, success: true }, cb))).toEqual({ ok: false, error: "NOT_ACTIVE" });

    const started = nextView(a);
    expect(await call((cb) => a.emit("challenge:respond", { matchId, id: va.id, accept: true }, cb))).toEqual({ ok: true });
    await call((cb) => b.emit("challenge:respond", { matchId, id: va.id, accept: true }, cb));
    expect((await started).status).toBeDefined();
    await expect.poll(async () => (await db.matchChallenge.findUniqueOrThrow({ where: { id: va.id } })).status).toBe("ACTIVE");

    // Too early, then fine after half the duration.
    expect(await call((cb) => a.emit("challenge:report", { matchId, id: va.id, success: true }, cb))).toEqual({ ok: false, error: "TOO_EARLY" });
    await new Promise((r) => setTimeout(r, 550));
    const resultA = once(a, "challenge:result");
    const resultB = once(b, "challenge:result");
    expect(await call((cb) => a.emit("challenge:report", { matchId, id: va.id, success: true }, cb))).toEqual({ ok: true });
    expect(await call((cb) => b.emit("challenge:report", { matchId, id: va.id, success: true }, cb))).toEqual({ ok: true });
    const [ra, rb] = await Promise.all([resultA, resultB]);
    expect(ra).toMatchObject({ status: "COMPLETED", reward: { coins: 15, xp: 20, balance: 15 } });
    expect(rb).toMatchObject({ status: "COMPLETED", reward: { coins: 15 } });

    // A duplicate report can't pay again.
    expect((await call((cb: (r: { ok: boolean }) => void) => a.emit("challenge:report", { matchId, id: va.id, success: true }, cb))).ok).toBe(false);
    for (const u of [ua, ub]) {
      expect(await db.user.findUniqueOrThrow({ where: { id: u.id } })).toMatchObject({ coinBalance: 15, xp: 20 + 5 + 10, totalChallengesCompleted: 1 }) // challenge + match + day-1 streak XP;
    }
    expect(await db.coinTransaction.count()).toBe(2);
  });

  it("keeps secret missions secret and needs the partner to confirm", async () => {
    await server.close();
    // rand 0.99 -> first pick SHARED; we decline it, then the SECRET one comes with assignee users[1]=bob.
    await startServer({ challenges: { firstOfferDelayMs: 10, nextOfferDelayMs: 20, rand: () => 0.99 } });
    await seedCatalog();
    const { ub, a, b, matchId } = await activePair();

    const first = await nextView(a);
    let bSawSecret = false;
    const secretView = nextView(b);
    a.on("challenge:state", (d) => {
      if (d.view?.kind === "SECRET" && d.view.role !== "verifier") bSawSecret = true;
    });
    await call((cb) => a.emit("challenge:respond", { matchId, id: first.id, accept: false }, cb));

    let vb = await secretView;
    while (vb.kind !== "SECRET") vb = await nextView(b);
    expect(vb).toMatchObject({ role: "assignee", title: "Say the Word" });
    expect(vb.prompt).toMatch(/The word is/);

    // Partner can't accept it.
    expect(await call((cb) => a.emit("challenge:respond", { matchId, id: vb.id, accept: true }, cb))).toEqual({ ok: false, error: "NOT_YOUR_TURN" });
    await call((cb) => b.emit("challenge:respond", { matchId, id: vb.id, accept: true }, cb));
    await new Promise((r) => setTimeout(r, 1050));

    const verify = nextView(a);
    expect(await call((cb) => b.emit("challenge:report", { matchId, id: vb.id, success: true }, cb))).toEqual({ ok: true });
    const va = await verify;
    expect(va).toMatchObject({ role: "verifier", awaitingVerification: true });
    expect(va.verifyQuestion).toMatch(/get you to say/);
    expect(bSawSecret).toBe(false);

    const resultB = once(b, "challenge:result");
    const resultA = once(a, "challenge:result");
    await call((cb) => a.emit("challenge:report", { matchId, id: vb.id, success: true }, cb));
    expect(await resultB).toMatchObject({ status: "COMPLETED", reward: { coins: 45, xp: 55 } });
    expect(await resultA).toMatchObject({ status: "COMPLETED", reward: null });
    expect((await db.user.findUniqueOrThrow({ where: { id: ub.id } })).coinBalance).toBe(45);
  });

  it("cancels the running challenge without rewards when the match ends", async () => {
    await server.close();
    await startServer({ challenges: { firstOfferDelayMs: 10, rand: () => 0 } });
    await seedCatalog();
    const { a, b, matchId } = await activePair();
    const v = await nextView(a);
    await call((cb) => a.emit("challenge:respond", { matchId, id: v.id, accept: true }, cb));
    await call((cb) => b.emit("challenge:respond", { matchId, id: v.id, accept: true }, cb));
    await call((cb) => a.emit("match:leave", { matchId, requeue: false }, cb));
    await expect.poll(async () => (await db.matchChallenge.findUniqueOrThrow({ where: { id: v.id } })).status).toBe("CANCELLED");
    expect(await db.coinTransaction.count()).toBe(0);
  });
});
