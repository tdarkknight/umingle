import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/server/auth/current-user";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ProfileForm } from "./profile-form";
import { signOutEverywhereAction } from "./actions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Profile</CardTitle>
            <CardDescription>
              How others see you.{" "}
              <Link href={`/u/${user.username}`} className="underline">
                View public profile
              </Link>
            </CardDescription>
          </div>
        </CardHeader>
        <ProfileForm username={user.username} bio={user.bio ?? ""} profileVisibility={user.profileVisibility} />
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Account</CardTitle>
            <CardDescription>Signed in as {user.email}. Your email and date of birth are never shown to other users.</CardDescription>
          </div>
        </CardHeader>
        <div className="flex flex-wrap gap-3">
          {user.hasPassword ? (
            <Button asChild variant="secondary">
              <Link href="/forgot-password">Change password</Link>
            </Button>
          ) : null}
          <form action={signOutEverywhereAction}>
            <Button type="submit" variant="outline">
              Sign out on all devices
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
