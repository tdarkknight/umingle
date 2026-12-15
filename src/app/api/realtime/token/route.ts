import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, isSuspended } from "@/server/auth/current-user";
import { env, realtimeConfig } from "@/server/env";
import { createRealtimeToken } from "@/lib/realtime/token";
import { rateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Issues a 2-minute token for the realtime server plus the ICE (STUN/TURN)
 * servers the browser should use. Same-origin POST only.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && !sameOrigin(request, origin)) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (user.ageEligibilityStatus !== "ELIGIBLE") return NextResponse.json({ error: "INELIGIBLE" }, { status: 403 });
  if (isSuspended(user)) return NextResponse.json({ error: "SUSPENDED" }, { status: 403 });
  if (!rateLimit(`rt-token:${user.id}`, 30, 60_000).ok) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });

  const config = realtimeConfig();
  if (!config) return NextResponse.json({ error: "NOT_CONFIGURED" }, { status: 503 });

  return NextResponse.json(
    { token: createRealtimeToken(user.id, config.secret), url: config.url, iceServers: config.iceServers },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** The Origin must be this app: its configured URL or the Host it was reached on. */
function sameOrigin(request: NextRequest, origin: string) {
  const allowed = new Set([request.nextUrl.origin, new URL(env().APP_URL).origin]);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (host) {
    const proto = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
    allowed.add(`${proto}://${host}`);
  }
  return allowed.has(origin);
}
