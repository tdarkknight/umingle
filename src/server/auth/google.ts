import "server-only";
import { Google } from "arctic";
import { env, isGoogleConfigured } from "@/server/env";

export function googleClient() {
  if (!isGoogleConfigured()) return null;
  const e = env();
  return new Google(e.GOOGLE_CLIENT_ID!, e.GOOGLE_CLIENT_SECRET!, `${e.APP_URL}/api/auth/google/callback`);
}

export type GoogleProfile = {
  sub: string;
  email: string;
  email_verified: boolean;
};

/** Decodes the ID token payload. Safe without signature checks because it came
 * straight from Google's token endpoint over TLS in exchange for our secret. */
export function decodeGoogleIdToken(idToken: string): GoogleProfile {
  const payload = idToken.split(".")[1];
  if (!payload) throw new Error("Malformed ID token");
  const json = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  if (typeof json.sub !== "string" || typeof json.email !== "string") throw new Error("ID token missing claims");
  return { sub: json.sub, email: json.email.toLowerCase(), email_verified: json.email_verified === true };
}
