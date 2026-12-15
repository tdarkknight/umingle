import { describe, expect, it } from "vitest";
import { ACCEPT_WINDOW_MS, VERIFY_GRACE_MS, offer, report, respond, rewardedUsers, tick, cancel, type ChallengeState } from "./state";

const users = ["a", "b"] as const;
const shared = (now = 0) => offer({ kind: "SHARED", users, durationMs: 30_000, now });
const secret = (now = 0) => offer({ kind: "SECRET", users, assigneeId: "a", durationMs: 60_000, now });

function ok(out: ReturnType<typeof respond>): ChallengeState {
  if (!out.ok) throw new Error(out.error);
  return out.state;
}

describe("shared challenge", () => {
  it("starts only when both accept", () => {
    let s = ok(respond(shared(), "a", true, 1000));
    expect(s.status).toBe("PENDING");
    s = ok(respond(s, "b", true, 2000));
    expect(s).toMatchObject({ status: "ACTIVE", startedAt: 2000 });
  });

  it("either player can decline", () => {
    expect(ok(respond(shared(), "b", false, 1)).status).toBe("DECLINED");
  });

  it("expires if not accepted in time", () => {
    expect(ok(respond(shared(), "a", true, ACCEPT_WINDOW_MS)).status).toBe("EXPIRED");
    expect(tick(shared(), ACCEPT_WINDOW_MS).status).toBe("EXPIRED");
    expect(tick(shared(), ACCEPT_WINDOW_MS - 1).status).toBe("PENDING");
  });

  it("rejects outsiders and early reports", () => {
    expect(respond(shared(), "eve", true, 1)).toEqual({ ok: false, error: "NOT_PARTICIPANT" });
    let s = ok(respond(ok(respond(shared(), "a", true, 0)), "b", true, 0));
    expect(report(s, "a", true, 14_999)).toEqual({ ok: false, error: "TOO_EARLY" });
    s = ok(report(s, "a", true, 15_000));
    expect(s.status).toBe("ACTIVE");
    expect(report(s, "a", true, 15_001)).toEqual({ ok: false, error: "ALREADY_ANSWERED" });
  });

  it("needs both to agree it worked; disagreement is a dispute", () => {
    const active = ok(respond(ok(respond(shared(), "a", true, 0)), "b", true, 0));
    const both = ok(report(ok(report(active, "a", true, 20_000)), "b", true, 20_000));
    expect(both.status).toBe("COMPLETED");
    expect(rewardedUsers(both)).toEqual(["a", "b"]);
    expect(ok(report(ok(report(active, "a", true, 20_000)), "b", false, 20_000)).status).toBe("DISPUTED");
    expect(ok(report(ok(report(active, "a", false, 20_000)), "b", false, 20_000)).status).toBe("CANCELLED");
  });

  it("expires if nobody reports before the grace period ends", () => {
    const active = ok(respond(ok(respond(shared(), "a", true, 0)), "b", true, 0));
    expect(tick(active, 30_000 + VERIFY_GRACE_MS).status).toBe("EXPIRED");
  });

  it("can't reward a pending or cancelled challenge", () => {
    expect(rewardedUsers(shared())).toEqual([]);
    expect(cancel(shared()).status).toBe("CANCELLED");
  });
});

describe("secret challenge", () => {
  it("only the assignee accepts; the partner can't", () => {
    expect(respond(secret(), "b", true, 0)).toEqual({ ok: false, error: "NOT_YOUR_TURN" });
    expect(ok(respond(secret(), "a", true, 0)).status).toBe("ACTIVE");
  });

  it("needs the partner to confirm the assignee's claim", () => {
    const active = ok(respond(secret(), "a", true, 0));
    expect(report(active, "b", true, 20_000)).toEqual({ ok: false, error: "NOT_YOUR_TURN" });
    const claimed = ok(report(active, "a", true, 20_000));
    expect(claimed.status).toBe("ACTIVE");
    const done = ok(report(claimed, "b", true, 21_000));
    expect(done.status).toBe("COMPLETED");
    expect(rewardedUsers(done)).toEqual(["a"]);
    expect(ok(report(claimed, "b", false, 21_000)).status).toBe("DISPUTED");
  });

  it("the assignee giving up ends it without a reward", () => {
    const active = ok(respond(secret(), "a", true, 0));
    const s = ok(report(active, "a", false, 20_000));
    expect(s.status).toBe("CANCELLED");
    expect(rewardedUsers(s)).toEqual([]);
  });

  it("requires an assignee from the match", () => {
    expect(() => offer({ kind: "SECRET", users, assigneeId: "eve", durationMs: 1000, now: 0 })).toThrow();
  });
});
