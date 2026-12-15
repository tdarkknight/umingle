"use client";
import { useState } from "react";
import { Flag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import type { ReportReason } from "@/lib/realtime/protocol";

const REASONS: { value: ReportReason; label: string }[] = [
  { value: "NUDITY_SEXUAL", label: "Nudity or sexual content" },
  { value: "MINOR_SAFETY", label: "Seems to be under 18" },
  { value: "HARASSMENT", label: "Harassment or bullying" },
  { value: "HATE", label: "Hate speech or symbols" },
  { value: "VIOLENCE_SELF_HARM", label: "Violence or self-harm" },
  { value: "SPAM_SCAM", label: "Spam, scam or advertising" },
  { value: "OTHER", label: "Something else" },
];

export function ReportDialog({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (reason: ReportReason, details: string) => Promise<boolean>;
}) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open) return null;

  async function submit() {
    if (!reason) return;
    setBusy(true);
    setError(null);
    const ok = await onSubmit(reason, details);
    setBusy(false);
    if (ok) {
      setReason(null);
      setDetails("");
      onClose();
    } else {
      setError("Couldn't send the report. The chat may have already ended.");
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="report-title" className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-card border border-border bg-surface p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="report-title" className="flex items-center gap-2 text-lg font-semibold">
            <Flag className="size-5 text-danger" aria-hidden /> Report this person
          </h2>
          <button onClick={onClose} className="rounded-lg p-1 text-muted hover:text-fg" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <p className="mb-4 text-sm text-muted">The chat ends immediately and you won&apos;t be matched with them again.</p>
        <fieldset className="space-y-2">
          <legend className="sr-only">Reason</legend>
          {REASONS.map((r) => (
            <label key={r.value} className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-sm has-[:checked]:border-danger has-[:checked]:bg-danger/10">
              <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="accent-danger" />
              {r.label}
            </label>
          ))}
        </fieldset>
        <Textarea
          className="mt-3"
          placeholder="Anything else moderators should know? (optional)"
          maxLength={1000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
        {error ? <p className="mt-2 text-sm text-red-300">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" disabled={!reason || busy} onClick={submit}>
            {busy ? "Sending…" : "Report and end chat"}
          </Button>
        </div>
      </div>
    </div>
  );
}
