import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { getCurrentUser } from "@/server/auth/current-user";
import { MINIMUM_AGE } from "@/lib/age";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Finish setting up" };

export default async function OnboardingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.ageEligibilityStatus === "ELIGIBLE") redirect("/dashboard");
  if (user.ageEligibilityStatus === "INELIGIBLE") redirect("/ineligible");
  const now = new Date();
  const maxDob = new Date(Date.UTC(now.getUTCFullYear() - MINIMUM_AGE, now.getUTCMonth(), now.getUTCDate())).toISOString().slice(0, 10);
  return (
    <Card className="p-7">
      <h1 className="text-2xl font-bold tracking-tight">One last step</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Pick a username and confirm your age.</p>
      <OnboardingForm maxDob={maxDob} />
    </Card>
  );
}
