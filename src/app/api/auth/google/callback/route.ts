import { NextResponse, type NextRequest } from "next/server";
import { googleClient, decodeGoogleIdToken } from "@/server/auth/google";
import { createSession } from "@/server/auth/session";
import { signInWithGoogle } from "@/server/services/accounts";
import { env } from "@/server/env";

function fail(request: NextRequest, reason: string) {
  const res = NextResponse.redirect(new URL(`/login?error=${reason}`, request.url));
  clearOAuthCookies(res);
  return res;
}

function clearOAuthCookies(res: NextResponse) {
  res.cookies.delete("g_oauth_state");
  res.cookies.delete("g_oauth_verifier");
  res.cookies.delete("g_oauth_invite");
}

export async function GET(request: NextRequest) {
  const google = googleClient();
  if (!google) return fail(request, "google_disabled");

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const storedState = request.cookies.get("g_oauth_state")?.value;
  const verifier = request.cookies.get("g_oauth_verifier")?.value;
  const invite = request.cookies.get("g_oauth_invite")?.value;

  if (!code || !state || !storedState || !verifier || state !== storedState) return fail(request, "oauth_failed");

  let profile;
  try {
    const tokens = await google.validateAuthorizationCode(code, verifier);
    profile = decodeGoogleIdToken(tokens.idToken());
  } catch {
    return fail(request, "oauth_failed");
  }

  const result = await signInWithGoogle(profile, { inviteOnly: env().INVITE_ONLY, inviteCode: invite });
  if (!result.ok) return fail(request, result.reason);

  await createSession(result.userId, request.headers.get("user-agent")?.slice(0, 300) ?? null);
  const res = NextResponse.redirect(new URL(result.isNew ? "/onboarding" : "/dashboard", request.url));
  clearOAuthCookies(res);
  return res;
}
