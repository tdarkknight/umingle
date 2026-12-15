import { describe, expect, it } from "vitest";
import { createRealtimeToken, verifyRealtimeToken, REALTIME_TOKEN_TTL_SECONDS } from "./token";

const SECRET = "x".repeat(40);

describe("realtime token", () => {
  it("round-trips a valid token", () => {
    const t = createRealtimeToken("user_1", SECRET, 1_000_000);
    expect(verifyRealtimeToken(t, SECRET, 1_000_000)?.sub).toBe("user_1");
  });

  it("expires", () => {
    const t = createRealtimeToken("user_1", SECRET, 0);
    expect(verifyRealtimeToken(t, SECRET, REALTIME_TOKEN_TTL_SECONDS * 1000 + 1)).toBeNull();
  });

  it("rejects tampering, wrong secret and garbage", () => {
    const t = createRealtimeToken("user_1", SECRET);
    const [body, mac] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "admin", exp: 9e9 })).toString("base64url");
    expect(verifyRealtimeToken(`${forged}.${mac}`, SECRET)).toBeNull();
    expect(verifyRealtimeToken(`${body}.${mac}x`, SECRET)).toBeNull();
    expect(verifyRealtimeToken(t, "y".repeat(40))).toBeNull();
    expect(verifyRealtimeToken(undefined, SECRET)).toBeNull();
    expect(verifyRealtimeToken("nope", SECRET)).toBeNull();
  });

  it("refuses short secrets", () => {
    expect(() => createRealtimeToken("u", "short")).toThrow();
  });
});
