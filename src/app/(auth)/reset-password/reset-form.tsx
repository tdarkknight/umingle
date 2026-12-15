"use client";
import { useActionState } from "react";
import { resetPasswordAction } from "../actions";
import { initialFormState } from "@/lib/form-state";
import { Field } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert } from "@/components/ui/alert";

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, initialFormState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="token" value={token} />
      <Field label="New password" name="password" type="password" autoComplete="new-password" required error={state.errors?.password} hint="At least 10 characters, with a letter and a number." />
      <Field label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" required error={state.errors?.confirmPassword} />
      {state.message || state.errors?.token ? <Alert tone="error">{state.message ?? "This reset link is invalid."}</Alert> : null}
      <SubmitButton className="w-full" size="lg" pendingText="Saving…">
        Set new password
      </SubmitButton>
    </form>
  );
}
