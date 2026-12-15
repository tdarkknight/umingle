import type { Metadata } from "next";
import { requireUser, isSuspended } from "@/server/auth/current-user";
import { realtimeConfig } from "@/server/env";
import { Card } from "@/components/ui/card";
import { VideoChat } from "@/components/chat/video-chat";
import { getEquipped } from "@/server/services/my-cosmetics";

export const metadata: Metadata = { title: "Match" };

export default async function ChatPage() {
  const user = await requireUser();
  if (isSuspended(user)) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <h1 className="text-lg font-semibold">Matching is paused for your account</h1>
        <p className="mt-2 text-sm text-muted">
          Your account is suspended{user.suspendedUntil ? ` until ${user.suspendedUntil.toUTCString()}` : ""}.
        </p>
      </Card>
    );
  }
  const config = realtimeConfig();
  if (!config) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <h1 className="text-lg font-semibold">Video chat isn&apos;t configured</h1>
        <p className="mt-2 text-sm text-muted">Set REALTIME_SECRET and NEXT_PUBLIC_REALTIME_URL and start the realtime server (see README).</p>
      </Card>
    );
  }
  const equipped = await getEquipped(user.id);
  return (
    <div className="mx-auto max-w-5xl">
      <VideoChat hasTurn={config.hasTurn} chatBackground={equipped.chatBackground ?? null} effect={equipped.effect ?? null} />
    </div>
  );
}
