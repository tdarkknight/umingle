import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Set a new password" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  return (
    <Card className="p-7">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Set a new password</h1>
      {token ? (
        <ResetForm token={token} />
      ) : (
        <Alert tone="error">
          This reset link is missing its token.{" "}
          <Link href="/forgot-password" className="underline">
            Request a new one
          </Link>
          .
        </Alert>
      )}
    </Card>
  );
}
