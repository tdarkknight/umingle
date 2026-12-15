import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Not available" };

export default function IneligiblePage() {
  return (
    <Card className="p-7 text-center">
      <h1 className="text-2xl font-bold tracking-tight">UMingle is for adults only</h1>
      <p className="mt-3 text-sm text-muted">
        You need to be at least 18 years old to use UMingle, because it connects you with strangers over live video.
      </p>
      <Link href="/" className="mt-6 inline-block text-sm text-fg underline">
        Back to home
      </Link>
    </Card>
  );
}
