import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic auth redirect only: checks that a session cookie exists.
 * Real authorization happens on the server for every page and action
 * (see src/server/auth/current-user.ts).
 */
export function proxy(request: NextRequest) {
  if (!request.cookies.has("umingle_session")) {
    const url = new URL(process.env.GUEST_MODE === "true" ? "/start" : "/login", request.url);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/chat/:path*", "/missions/:path*", "/wallet/:path*", "/leaderboard/:path*", "/shop/:path*", "/inventory/:path*", "/settings/:path*", "/onboarding/:path*"],
};
