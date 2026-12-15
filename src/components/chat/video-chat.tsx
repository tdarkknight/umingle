"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Ban, Camera, CameraOff, Flag, Loader2, Mic, MicOff, Search, SkipForward, Square, Video, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { UserAvatar, Username } from "@/components/ui/user-avatar";
import { CHAT_BACKGROUNDS } from "@/lib/cosmetics";
import { ConfettiBurst } from "./confetti";
import { cn } from "@/lib/utils";
import { useVideoChat, type ChatPhase, type MediaErrorKind } from "./use-video-chat";
import { VideoTile } from "./video-tile";
import { ReportDialog } from "./report-dialog";
import { ChallengePanel, ChallengeResultToast, ProgressNotice } from "./challenge-panel";
import { useRouter } from "next/navigation";
import { CoinAmount } from "@/components/ui/coin";

const MEDIA_ERRORS: Record<MediaErrorKind, { title: string; body: string }> = {
  denied: {
    title: "Camera or microphone blocked",
    body: "Allow camera and microphone access in your browser's address bar (the camera icon), then try again.",
  },
  "not-found": { title: "No camera or microphone found", body: "Connect a camera and microphone, then try again." },
  "in-use": { title: "Camera is busy", body: "Another app or tab is using your camera. Close it and try again." },
  insecure: { title: "Secure connection required", body: "Video chat only works over HTTPS (or on localhost)." },
  unknown: { title: "Couldn't start your camera", body: "Something went wrong opening your camera. Please try again." },
};

export function VideoChat({ hasTurn, chatBackground, effect }: { hasTurn: boolean; chatBackground?: string | null; effect?: string | null }) {
  const chat = useVideoChat();
  const { phase } = chat;
  const [reportOpen, setReportOpen] = useState(false);
  const router = useRouter();
  // Refresh server-rendered bits (nav coin balance) after a reward.
  useEffect(() => {
    if (chat.balance !== null) router.refresh();
  }, [chat.balance, router]);
  const inMatch = phase.name === "matched" || phase.name === "connected" || phase.name === "peer-reconnecting";
  const busy = phase.name === "searching" || phase.name === "connecting" || inMatch || phase.name === "self-reconnecting";
  const peer = inMatch ? phase.peer : null;

  return (
    <div className="space-y-4">
      <div
        className={cn(
          "relative overflow-hidden rounded-[1.75rem] border border-white/10 shadow-[0_30px_80px_-30px_rgb(99_102_241_/_0.55)] transition-shadow duration-500",
          phase.name === "connected" && "shadow-[0_30px_90px_-24px_rgb(34_211_238_/_0.45)]",
          (chatBackground && CHAT_BACKGROUNDS[chatBackground]) || "bg-black",
        )}
      >
        <div className="relative aspect-[3/4] max-h-[72dvh] w-full sm:aspect-video">
          {/* Remote video */}
          <VideoTile stream={chat.remoteStream} label={peer ? `${peer.username}'s video` : "Partner video"} className={cn(!chat.remoteStream && "opacity-0")} />

          {/* Status overlay when there is no remote video */}
          {!chat.remoteStream ? <StatusOverlay phase={phase} onEnable={chat.enableMedia} onStart={chat.start} /> : null}

          {/* Top bar */}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-black/70 via-black/20 to-transparent p-4">
            {peer ? (
              <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/40 py-1 pl-1 pr-3 backdrop-blur-md">
                <UserAvatar username={peer.username} size={28} avatar={peer.cosmetics.avatar} frame={peer.cosmetics.frame} />
                <Username name={peer.username} effect={peer.cosmetics.nameEffect} className="text-sm font-semibold" />
                <Badge variant="primary">Lv {peer.level}</Badge>
              </div>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              {chat.balance !== null ? <CoinAmount amount={chat.balance} className="rounded-full bg-black/50 px-3 py-1 text-xs backdrop-blur" /> : null}
              <StatusPill phase={phase} />
            </div>
          </div>

          {/* Confetti Burst cosmetic: plays over the whole video on a completed challenge */}
          {chat.challengeResult?.status === "COMPLETED" && effect === "fx-confetti" ? (
            <ConfettiBurst seed={chat.challengeResult.title.length * 31 + (chat.challengeResult.reward?.xp ?? 7)} />
          ) : null}

          {/* Challenge card + results */}
          <div className="absolute bottom-4 left-4 right-4 flex flex-col items-start gap-2 sm:right-56">
            {chat.notices.map((n) => (
              <ProgressNotice key={n.id} {...n} onDismiss={chat.dismissNotice} />
            ))}
            {chat.challengeResult ? <ChallengeResultToast result={chat.challengeResult} onDismiss={chat.dismissResult} /> : null}
            {chat.challenge && phase.name === "connected" ? (
              <ChallengePanel
                key={chat.challenge.view.id + chat.challenge.view.role}
                view={chat.challenge.view}
                clockOffset={chat.challenge.clockOffset}
                onRespond={chat.respondChallenge}
                onReport={chat.reportChallenge}
              />
            ) : null}
          </div>

          {/* Local preview */}
          <div className="absolute right-4 top-16 w-24 overflow-hidden rounded-2xl sm:top-auto sm:bottom-4 border border-white/20 shadow-[0_12px_40px_-8px_rgb(0_0_0_/_0.8)] ring-1 ring-black/40 sm:w-48">
            <div className="relative aspect-[3/4] sm:aspect-video">
              <VideoTile stream={chat.localStream} muted mirrored label="Your camera" className={cn(!chat.camOn && "opacity-0")} />
              {!chat.localStream || !chat.camOn ? (
                <div className="absolute inset-0 grid place-items-center bg-white/[0.04] text-muted">
                  <CameraOff className="size-5" aria-hidden />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="glass mx-auto flex w-fit max-w-full items-center justify-center gap-1.5 rounded-full p-1.5 sm:gap-2 sm:p-2">
        <Button variant="secondary" size="icon" className={cn(!chat.micOn && "border-danger/40 bg-danger/15")} onClick={chat.toggleMic} disabled={!chat.localStream} aria-pressed={!chat.micOn} aria-label={chat.micOn ? "Mute microphone" : "Unmute microphone"}>
          {chat.micOn ? <Mic /> : <MicOff className="text-danger" />}
        </Button>
        <Button variant="secondary" size="icon" className={cn(!chat.camOn && "border-danger/40 bg-danger/15")} onClick={chat.toggleCam} disabled={!chat.localStream} aria-pressed={!chat.camOn} aria-label={chat.camOn ? "Turn camera off" : "Turn camera on"}>
          {chat.camOn ? <Camera /> : <CameraOff className="text-danger" />}
        </Button>

        {busy ? (
          <>
            <Button size="lg" onClick={chat.next} disabled={!inMatch} className="min-w-28 sm:min-w-36">
              <SkipForward aria-hidden /> Next
            </Button>
            <Button size="lg" variant="secondary" onClick={chat.stop} aria-label="Stop" className="px-4 sm:px-7">
              <Square aria-hidden /> <span className="hidden sm:inline">Stop</span>
            </Button>
          </>
        ) : (
          <Button size="lg" onClick={chat.start} disabled={phase.name === "media-pending" || phase.name === "error"} className="min-w-44">
            <Video aria-hidden /> Start Matching
          </Button>
        )}

        <span aria-hidden className="mx-1 hidden h-7 w-px bg-white/10 sm:block" />
        <Button variant="ghost" size="lg" aria-label="Report" onClick={() => setReportOpen(true)} disabled={!inMatch} className="px-4 text-red-300 sm:px-7 hover:bg-red-500/10 hover:text-red-200">
          <Flag aria-hidden /> <span className="hidden sm:inline">Report</span>
        </Button>
        <Button
          variant="ghost"
          size="lg"
          aria-label="Block"
          className="px-4 sm:px-7"
          onClick={() => {
            if (window.confirm("Block this person? You won't be matched with them again.")) void chat.block();
          }}
          disabled={!inMatch}
        >
          <Ban aria-hidden /> <span className="hidden sm:inline">Block</span>
        </Button>
      </div>

      {phase.name === "ready" && phase.notice ? <Alert tone="info">{phase.notice}</Alert> : null}
      {phase.name === "error" ? (
        <Alert tone="error">
          {phase.message}{" "}
          <button className="underline" onClick={() => window.location.reload()}>
            Reload
          </button>
        </Alert>
      ) : null}

      <p className="text-center text-xs text-muted">
        Be kind and keep it clean. Video goes directly between you and your match and is never recorded.{" "}
        <Link href="/guidelines" className="underline">
          Guidelines
        </Link>
        {!hasTurn ? " · Some networks may fail to connect until a TURN server is configured." : null}
      </p>

      <ReportDialog open={reportOpen} onClose={() => setReportOpen(false)} onSubmit={chat.report} />
    </div>
  );
}

function StatusPill({ phase }: { phase: ChatPhase }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (phase.name !== "connected") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase.name]);

  const map: Partial<Record<ChatPhase["name"], { text: string; dot: string }>> = {
    searching: { text: "Searching", dot: "bg-accent-bright animate-pulse" },
    connecting: { text: "Connecting", dot: "bg-warning animate-pulse" },
    matched: { text: "Connecting video", dot: "bg-warning animate-pulse" },
    "peer-reconnecting": { text: "Partner reconnecting", dot: "bg-warning animate-pulse" },
    "self-reconnecting": { text: "Reconnecting", dot: "bg-warning animate-pulse" },
  };
  if (phase.name === "connected") {
    const s = Math.max(0, Math.floor((now - phase.since) / 1000));
    return (
      <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-3 py-1 text-xs font-medium tabular-nums backdrop-blur-md" role="status">
        <span className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-success/70" /><span className="relative size-2 rounded-full bg-success" /></span> Live · {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
      </span>
    );
  }
  const item = map[phase.name];
  if (!item) return null;
  return (
    <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-3 py-1 text-xs font-medium backdrop-blur-md" role="status">
      <span className={cn("size-2 rounded-full", item.dot)} /> {item.text}
    </span>
  );
}

function StatusOverlay({ phase, onEnable, onStart }: { phase: ChatPhase; onEnable: () => void; onStart: () => void }) {
  const wrap = "absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_50%_40%,rgb(76_42_138_/_0.55),rgb(11_21_48_/_0.9)_60%,#07070c)] p-6 text-center";
  switch (phase.name) {
    case "idle":
      return (
        <div className={wrap}>
          <div className="max-w-sm">
            <span className="mx-auto grid size-16 place-items-center rounded-2xl border border-white/10 bg-white/[0.06] shadow-[0_0_40px_-6px_rgb(56_189_248_/_0.6)]">
              <Video className="size-7 text-accent-bright" aria-hidden />
            </span>
            <h2 className="mt-5 text-2xl font-bold">Ready to meet someone?</h2>
            <p className="mt-2 text-sm text-muted">We&apos;ll ask for camera and microphone access. Nothing is recorded.</p>
            <Button className="mt-5" onClick={onEnable}>
              <Camera aria-hidden /> Turn on camera
            </Button>
          </div>
        </div>
      );
    case "media-pending":
      return (
        <div className={wrap}>
          <p className="flex items-center gap-2 text-sm text-muted">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Waiting for camera permission…
          </p>
        </div>
      );
    case "media-error": {
      const e = MEDIA_ERRORS[phase.kind];
      return (
        <div className={wrap}>
          <div className="max-w-sm">
            <AlertTriangle className="mx-auto size-10 text-warning" aria-hidden />
            <h2 className="mt-3 text-lg font-bold">{e.title}</h2>
            <p className="mt-2 text-sm text-muted">{e.body}</p>
            <Button className="mt-5" variant="secondary" onClick={onEnable}>
              Try again
            </Button>
          </div>
        </div>
      );
    }
    case "ready":
      return (
        <div className={wrap}>
          <div className="max-w-sm">
            <h2 className="text-2xl font-bold">You look great. ✨</h2>
            <p className="mt-2 text-sm text-muted">Press Start to be matched with a random person.</p>
            <Button className="mt-5" size="lg" onClick={onStart}>
              <Video aria-hidden /> Start Matching
            </Button>
          </div>
        </div>
      );
    case "connecting":
    case "searching":
      return (
        <div className={wrap}>
          <div>
            <div className="relative mx-auto size-20">
              <span className="absolute -inset-6 animate-ping rounded-full bg-primary/15 [animation-duration:2s]" />
              <span className="absolute inset-0 animate-ping rounded-full bg-primary/30" />
              <span className="relative grid size-20 place-items-center rounded-full bg-brand-gradient">
                <Search className="size-8 text-white" aria-hidden />
              </span>
            </div>
            <p className="mt-5 font-semibold">{phase.name === "connecting" ? "Connecting…" : "Looking for someone…"}</p>
            <p className="mt-1 text-xs text-muted">Private beta: matches depend on who&apos;s online right now.</p>
          </div>
        </div>
      );
    case "matched":
      return (
        <div className={wrap}>
          <p className="flex items-center gap-2 text-sm">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Matched with <strong>{phase.peer.username}</strong>. Connecting video…
          </p>
        </div>
      );
    case "peer-reconnecting":
      return (
        <div className={wrap}>
          <p className="flex items-center gap-2 text-sm">
            <WifiOff className="size-4" aria-hidden /> {phase.peer.username} lost connection. Waiting a few seconds…
          </p>
        </div>
      );
    case "self-reconnecting":
      return (
        <div className={wrap}>
          <p className="flex items-center gap-2 text-sm">
            <WifiOff className="size-4" aria-hidden /> Connection lost. Reconnecting…
          </p>
        </div>
      );
    case "connected":
      return (
        <div className={wrap}>
          <p className="text-sm text-muted">{phase.peer.username} has their camera off.</p>
        </div>
      );
    case "error":
      return (
        <div className={wrap}>
          <AlertTriangle className="size-10 text-danger" aria-hidden />
        </div>
      );
  }
}
