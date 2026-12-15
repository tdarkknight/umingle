import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Short-lived token that lets a signed-in browser open a socket to the
 * realtime server (which may live on another domain, so it can't read the
 * session cookie). Format: base64url(json payload).base64url(hmac-sha256).
 * The realtime server re-checks the user in the database on every connect,
 * so a stolen token is only useful for its 2-minute lifetime.
 */
export type RealtimeTokenPayload = { sub: string; exp: number };

export const REALTIME_TOKEN_TTL_SECONDS = 120;

function sign(data: string, secret: string) {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export function createRealtimeToken(userId: string, secret: string, now = Date.now()): string {
  if (secret.length < 32) throw new Error("REALTIME_SECRET must be at least 32 characters");
  const payload: RealtimeTokenPayload = { sub: userId, exp: Math.floor(now / 1000) + REALTIME_TOKEN_TTL_SECONDS };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function verifyRealtimeToken(token: unknown, secret: string, now = Date.now()): RealtimeTokenPayload | null {
  if (typeof token !== "string" || token.length > 1000) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as RealtimeTokenPayload;
    if (typeof payload.sub !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp * 1000 <= now) return null;
    return payload;
  } catch {
    return null;
  }
}
