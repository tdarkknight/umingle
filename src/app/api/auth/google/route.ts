import { NextResponse, type NextRequest } from "next/server";
import { generateCodeVerifier, generateState } from "arctic";
import { googleClient } from "@/server/auth/google";

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 10 * 60,
};

/** Starts Google OAuth (PKCE). An optional ?invite= is carried in a short-lived cookie. */
export async function GET(request: NextRequest) {
  const google = googleClient();
  if (!google) return NextResponse.redirect(new URL("/login?error=google_disabled", request.url));

  const state = generateState();
  const codeVerifier = generateCodeVerifier();
  const url = google.createAuthorizationURL(state, codeVerifier, ["openid", "email"]);

  const response = NextResponse.redirect(url);
  response.cookies.set("g_oauth_state", state, COOKIE_OPTS);
  response.cookies.set("g_oauth_verifier", codeVerifier, COOKIE_OPTS);
  const invite = request.nextUrl.searchParams.get("invite")?.trim().slice(0, 64);
  if (invite) response.cookies.set("g_oauth_invite", invite, COOKIE_OPTS);
  return response;
}
