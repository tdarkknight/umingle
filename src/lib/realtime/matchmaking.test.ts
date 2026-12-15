import { describe, expect, it } from "vitest";
import { MatchQueue, canPair, type QueueEntry } from "./matchmaking";

const entry = (userId: string, opts: Partial<QueueEntry> = {}): QueueEntry => ({
  userId,
  joinedAt: 0,
  blocked: new Set(),
  recentPartners: new Map(),
  ...opts,
});

describe("canPair", () => {
  it("pairs two strangers", () => {
    expect(canPair(entry("a"), entry("b"), 0)).toBe(true);
  });
  it("never pairs a user with themselves", () => {
    expect(canPair(entry("a"), entry("a"), 0)).toBe(false);
  });
  it("respects blocks in either direction", () => {
    expect(canPair(entry("a", { blocked: new Set(["b"]) }), entry("b"), 0)).toBe(false);
    expect(canPair(entry("a"), entry("b", { blocked: new Set(["a"]) }), 0)).toBe(false);
  });
  it("applies the repeat-match cooldown from either side", () => {
    const recent = new Map([["b", 1000]]);
    expect(canPair(entry("a", { recentPartners: recent }), entry("b"), 1000 + 5_000, 10_000)).toBe(false);
    expect(canPair(entry("b"), entry("a", { recentPartners: recent }), 1000 + 5_000, 10_000)).toBe(false);
    expect(canPair(entry("a", { recentPartners: recent }), entry("b"), 1000 + 10_000, 10_000)).toBe(true);
  });
});

describe("MatchQueue", () => {
  it("waits alone, then pairs with the longest-waiting compatible user", () => {
    const q = new MatchQueue(10_000);
    expect(q.enqueue(entry("a"), 0)).toBeNull();
    expect(q.enqueue(entry("b", { blocked: new Set(["a"]) }), 0)).toBeNull();
    const pair = q.enqueue(entry("c"), 0);
    expect(pair?.a.userId).toBe("a");
    expect(pair?.b.userId).toBe("c");
    expect(q.size).toBe(1);
    expect(q.position("b")).toBe(1);
  });

  it("re-joining replaces the old entry instead of duplicating", () => {
    const q = new MatchQueue();
    q.enqueue(entry("a"), 0);
    q.enqueue(entry("a"), 1);
    expect(q.size).toBe(1);
  });

  it("stops pairing people after a block is recorded", () => {
    const q = new MatchQueue();
    q.enqueue(entry("a"), 0);
    q.addBlock("b", "a");
    expect(q.enqueue(entry("b"), 0)).toBeNull();
  });

  it("remove() takes a user out", () => {
    const q = new MatchQueue();
    q.enqueue(entry("a"), 0);
    expect(q.remove("a")).toBe(true);
    expect(q.has("a")).toBe(false);
  });
});

describe("cooldownFromEnv", () => {
  it("defaults to 10 minutes, accepts 0 to disable, rejects junk", async () => {
    const { cooldownFromEnv, REPEAT_MATCH_COOLDOWN_MS } = await import("./matchmaking");
    expect(cooldownFromEnv(undefined)).toBe(REPEAT_MATCH_COOLDOWN_MS);
    expect(cooldownFromEnv("")).toBe(REPEAT_MATCH_COOLDOWN_MS);
    expect(cooldownFromEnv("0")).toBe(0);
    expect(cooldownFromEnv("30")).toBe(30_000);
    expect(() => cooldownFromEnv("-1")).toThrow();
    expect(() => cooldownFromEnv("soon")).toThrow();
  });

  it("with cooldown 0 the same pair can rematch immediately", async () => {
    const { canPair } = await import("./matchmaking");
    const now = Date.now();
    const a = { userId: "a", blocked: new Set<string>(), recentPartners: new Map([["b", now]]), joinedAt: now };
    const b = { userId: "b", blocked: new Set<string>(), recentPartners: new Map([["a", now]]), joinedAt: now };
    expect(canPair(a as never, b as never, now, 0)).toBe(true);
    expect(canPair(a as never, b as never, now)).toBe(false);
  });
});
