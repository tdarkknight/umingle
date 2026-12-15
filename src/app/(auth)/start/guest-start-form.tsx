"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Video } from "lucide-react";
import { guestStartAction } from "../actions";
import { initialFormState } from "@/lib/form-state";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert } from "@/components/ui/alert";

export function GuestStartForm() {
  const [state, action] = useActionState(guestStartAction, initialFormState);
  return (
    <form action={action} className="space-y-4">
      <label className="flex items-start gap-2.5 text-sm text-muted">
        <input type="checkbox" name="confirmAdult" className="mt-0.5 size-4 accent-primary" required />
        <span>
          I am 18 or older and agree to the{" "}
          <Link href="/guidelines" target="_blank" className="text-fg underline">
            community guidelines
          </Link>
          .
        </span>
      </label>
      {state.errors?.confirmAdult ? <p className="text-xs text-red-300">{state.errors.confirmAdult}</p> : null}
      {state.message ? <Alert tone="error">{state.message}</Alert> : null}
      <SubmitButton className="w-full" size="lg" pendingText="Starting…">
        <Video aria-hidden /> Start as guest
      </SubmitButton>
    </form>
  );
}
