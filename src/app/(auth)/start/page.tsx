import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { getCurrentUser } from "@/server/auth/current-user";
import { env } from "@/server/env";
import { GuestStartForm } from "./guest-start-form";

export const metadata: Metadata = { title: "Start" };
// GUEST_MODE is read at request time, never baked in at build.
export const dynamic = "force-dynamic";

export default async function StartPage() {
  if (!env().GUEST_MODE) redirect("/register");
  const user = await getCurrentUser();
  if (user) redirect("/chat");
  return (
    <Card className="p-7">
      <h1 className="text-2xl font-bold tracking-tight">Jump right in</h1>
      <p className="mt-1 mb-6 text-sm text-muted">No account needed. You get a random guest name and can start matching straight away.</p>
      <GuestStartForm />
      <p className="mt-6 text-center text-xs text-muted">
        Already have an account?{" "}
        <Link href="/login" className="text-fg underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
