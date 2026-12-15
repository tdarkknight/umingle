import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Divider, GoogleSignIn } from "@/components/forms/google-button";
import { getCurrentUser } from "@/server/auth/current-user";
import { env, isGoogleConfigured } from "@/server/env";
import { MINIMUM_AGE } from "@/lib/age";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  if (await getCurrentUser()) redirect("/dashboard");
  const sp = await searchParams;
  const invite = typeof sp.invite === "string" ? sp.invite.slice(0, 64) : undefined;
  const now = new Date();
  const maxDob = new Date(Date.UTC(now.getUTCFullYear() - MINIMUM_AGE, now.getUTCMonth(), now.getUTCDate()))
    .toISOString()
    .slice(0, 10);
  const inviteOnly = env().INVITE_ONLY;

  return (
    <Card className="p-7">
      <h1 className="text-2xl font-bold tracking-tight">Create your account</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Meet people, complete challenges, earn rewards.</p>
      <RegisterForm inviteOnly={inviteOnly} defaultInvite={invite} maxDob={maxDob} />
      {isGoogleConfigured() ? (
        <>
          <Divider />
          <GoogleSignIn inviteOnly={inviteOnly} label="Sign up with Google" />
        </>
      ) : null}
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-fg hover:underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
