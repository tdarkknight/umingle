import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Divider, GoogleSignIn } from "@/components/forms/google-button";
import { getCurrentUser } from "@/server/auth/current-user";
import { isGoogleConfigured } from "@/server/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const OAUTH_ERRORS: Record<string, string> = {
  oauth_failed: "Google sign-in failed. Please try again.",
  invite_required: "New accounts need an invite code during the beta. Enter it below the Google button on the sign-up page.",
  invite_invalid: "That invite code is invalid, used up or expired.",
  unverified_email: "Your Google email isn't verified.",
  banned: "This account has been banned for violating the community guidelines.",
  ineligible: "UMingle is only for adults aged 18 and over.",
  google_disabled: "Google sign-in isn't configured on this server.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/dashboard");
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? OAUTH_ERRORS[sp.error] : undefined;
  const reset = sp.reset === "1";

  return (
    <Card className="p-7">
      <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Sign in to keep your streak going.</p>
      {reset ? <Alert tone="success" className="mb-4">Password updated. Sign in with your new password.</Alert> : null}
      {error ? <Alert tone="error" className="mb-4">{error}</Alert> : null}
      <LoginForm />
      {isGoogleConfigured() ? (
        <>
          <Divider />
          <GoogleSignIn inviteOnly={false} label="Continue with Google" />
        </>
      ) : null}
      <p className="mt-6 text-center text-sm text-muted">
        New here?{" "}
        <Link href="/register" className="font-medium text-fg hover:underline">
          Create an account
        </Link>
      </p>
    </Card>
  );
}
