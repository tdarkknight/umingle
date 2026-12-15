"use client";

import { useEffect, useState } from "react";
import { Check, Clock, EyeOff, Sparkles, ThumbsDown, ThumbsUp, Users, X } from "lucide-react";
import type { ChallengeView } from "@/lib/realtime/protocol";
import type { ChallengeResult } from "./use-video-chat";
import { Badge } from "@/components/ui/badge";
import { CoinAmount } from "@/components/ui/coin";
import { cn } from "@/lib/utils";

function useServerNow(offset: number) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset), 250);
    return () => clearInterval(t);
  }, [offset]);
  return now;
}

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const ERRORS: Record<string, string> = {
  TOO_EARLY: "Give it a bit more time first.",
  NOT_ACTIVE: "This challenge isn't running.",
  NO_CHALLENGE: "This challenge already ended.",
};

export function ChallengePanel({
  view,
  clockOffset,
  onRespond,
  onReport,
}: {
  view: ChallengeView;
  clockOffset: number;
  onRespond: (accept: boolean) => Promise<boolean>;
  onReport: (success: boolean) => Promise<string | null>;
}) {
  const now = useServerNow(clockOffset);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const secret = view.kind === "SECRET";

  async function run<T>(fn: () => Promise<T>, toError: (r: T) => string | null) {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    setError(toError(r));
  }

  const header = (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className={cn("inline-flex items-center gap-1 font-semibold uppercase tracking-wide", secret ? "text-violet-300" : "text-sky-300")}>
        {secret ? <EyeOff className="size-3.5" aria-hidden /> : <Users className="size-3.5" aria-hidden />}
        {view.role === "verifier" ? "Secret mission" : secret ? "Secret mission · only you see this" : "Shared challenge"}
      </span>
      {view.role !== "verifier" ? <CoinAmount amount={view.rewardCoins} className="text-xs" /> : null}
    </div>
  );

  let body: React.ReactNode;
  if (view.role === "verifier") {
    body = (
      <>
        <p className="mt-2 text-sm">{view.verifyQuestion}</p>
        <div className="mt-3 flex gap-2">
          <ActionButton disabled={busy} onClick={() => run(() => onReport(true), (e) => (e ? ERRORS[e] ?? "Couldn't send." : null))} primary>
            <ThumbsUp className="size-4" aria-hidden /> Yes, they did
          </ActionButton>
          <ActionButton disabled={busy} onClick={() => run(() => onReport(false), (e) => (e ? ERRORS[e] ?? "Couldn't send." : null))}>
            <ThumbsDown className="size-4" aria-hidden /> No
          </ActionButton>
        </div>
      </>
    );
  } else if (view.status === "PENDING") {
    const left = view.deadline - now;
    body = (
      <>
        <p className="mt-2 text-sm text-muted">{view.description}</p>
        {view.prompt ? <p className="mt-2 whitespace-pre-line rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium">{view.prompt}</p> : null}
        <div className="mt-3 flex items-center gap-2">
          {view.youAccepted ? (
            <p className="flex-1 text-sm text-muted">Waiting for your partner to accept… {fmt(left)}</p>
          ) : (
            <>
              <ActionButton disabled={busy} onClick={() => run(() => onRespond(true), (ok) => (ok ? null : "Couldn't accept."))} primary>
                <Check className="size-4" aria-hidden /> Accept · {fmt(left)}
              </ActionButton>
              <ActionButton disabled={busy} onClick={() => run(() => onRespond(false), () => null)}>
                <X className="size-4" aria-hidden /> Skip
              </ActionButton>
            </>
          )}
        </div>
        {!secret && view.partnerAccepted && !view.youAccepted ? <p className="mt-2 text-xs text-sky-300">Your partner is in!</p> : null}
      </>
    );
  } else {
    const remaining = (view.endsAt ?? now) - now;
    const canReport = now >= (view.canReportAt ?? Infinity);
    const total = view.durationSeconds * 1000;
    const pct = Math.min(100, Math.max(0, ((total - remaining) / total) * 100));
    body = (
      <>
        {view.prompt ? <p className="mt-2 whitespace-pre-line rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium">{view.prompt}</p> : <p className="mt-2 text-sm text-muted">{view.description}</p>}
        <div className="mt-3 flex items-center gap-2 text-xs text-muted">
          <Clock className="size-3.5" aria-hidden />
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-brand-gradient transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <span className="tabular-nums">{remaining > 0 ? fmt(remaining) : "Time!"}</span>
        </div>
        {view.youReported || view.awaitingVerification ? (
          <p className="mt-3 text-sm text-muted">
            {secret ? "Waiting for your partner to confirm…" : view.partnerReported ? "Wrapping up…" : "Waiting for your partner's answer…"}
          </p>
        ) : (
          <div className="mt-3 flex gap-2">
            <ActionButton disabled={busy || !canReport} onClick={() => run(() => onReport(true), (e) => (e ? ERRORS[e] ?? "Couldn't send." : null))} primary>
              <Check className="size-4" aria-hidden /> {secret ? "I did it" : "We did it"}
            </ActionButton>
            <ActionButton disabled={busy || !canReport} onClick={() => run(() => onReport(false), (e) => (e ? ERRORS[e] ?? "Couldn't send." : null))}>
              {secret ? "Give up" : "We didn't"}
            </ActionButton>
          </div>
        )}
        {!canReport && !view.youReported ? <p className="mt-2 text-xs text-muted">You can answer in {fmt((view.canReportAt ?? now) - now)}.</p> : null}
      </>
    );
  }

  return (
    <div className="ring-gradient w-full max-w-sm rounded-2xl bg-black/55 p-4 shadow-[0_20px_60px_-15px_rgb(139_92_246_/_0.6)] backdrop-blur-xl animate-fade-in" role="region" aria-label="Challenge">
      {header}
      <h3 className="mt-1.5 flex items-center gap-2 text-base font-bold">
        {view.title}
        {view.role !== "verifier" ? <Badge variant="default" className="text-[10px]">{view.difficulty.toLowerCase()}</Badge> : null}
      </h3>
      {body}
      {error ? <p className="mt-2 text-xs text-red-300">{error}</p> : null}
    </div>
  );
}

function ActionButton({ primary, className, ...props }: React.ComponentProps<"button"> & { primary?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition disabled:opacity-40",
        primary ? "bg-brand-gradient text-white hover:brightness-110" : "bg-white/10 hover:bg-white/15",
        className,
      )}
      {...props}
    />
  );
}

const RESULT_TEXT: Record<ChallengeResult["status"], string> = {
  COMPLETED: "Challenge complete!",
  DECLINED: "Challenge skipped",
  EXPIRED: "Time ran out",
  CANCELLED: "No luck this time",
  DISPUTED: "You two didn't agree, so no reward this time",
};

export function ChallengeResultToast({ result, onDismiss }: { result: ChallengeResult; onDismiss: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 5000);
    return () => clearTimeout(t);
  }, [result, onDismiss]);
  const r = result.reward;
  return (
    <div role="status" className="w-full max-w-sm rounded-2xl border border-white/10 bg-black/55 p-3.5 backdrop-blur-xl animate-fade-in">
      <p className="flex items-center gap-2 text-sm font-semibold">
        {result.status === "COMPLETED" ? <Sparkles className="size-4 text-coin" aria-hidden /> : null}
        {RESULT_TEXT[result.status]}
      </p>
      <p className="text-xs text-muted">{result.title}</p>
      {r ? (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
          <CoinAmount amount={r.coins} />
          <span className="font-semibold text-violet-300">+{r.xp} XP</span>
          {r.leveledUp ? <Badge variant="primary">Level {r.level}!</Badge> : null}
        </div>
      ) : null}
      {r?.capped === "daily" ? <p className="mt-1 text-xs text-amber-300">You hit today&apos;s coin limit from challenges. XP still counts.</p> : null}
      {r?.capped === "pair" ? <p className="mt-1 text-xs text-amber-300">You&apos;ve already earned the max with this person today. Meet someone new for more rewards.</p> : null}
    </div>
  );
}

export function ProgressNotice({ id, title, detail, onDismiss }: { id: number; title: string; detail: string; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(id), 6000);
    return () => clearTimeout(t);
  }, [id, onDismiss]);
  return (
    <div role="status" className="w-full max-w-sm rounded-2xl border border-coin/40 bg-black/60 px-4 py-3 shadow-[0_0_40px_-10px_rgb(251_191_36_/_0.6)] backdrop-blur-xl animate-fade-in">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="size-4 text-coin" aria-hidden /> {title}
      </p>
      <p className="text-xs text-muted">{detail}</p>
    </div>
  );
}
