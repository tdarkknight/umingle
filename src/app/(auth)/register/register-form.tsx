"use client";
import { useActionState } from "react";
import Link from "next/link";
import { registerAction } from "../actions";
import { initialFormState } from "@/lib/form-state";
import { Field } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert } from "@/components/ui/alert";

export function RegisterForm({ inviteOnly, defaultInvite, maxDob }: { inviteOnly: boolean; defaultInvite?: string; maxDob: string }) {
  const [state, action] = useActionState(registerAction, initialFormState);
  const v = state.values;
  return (
    <form action={action} className="space-y-4" noValidate>
      {inviteOnly ? (
        <Field
          label="Invite code"
          name="inviteCode"
          autoComplete="off"
          placeholder="UM-XXXX-XXXX"
          defaultValue={v?.inviteCode ?? defaultInvite}
          error={state.errors?.inviteCode}
          hint="UMingle is in a private, invite-only beta."
          required
        />
      ) : null}
      <Field label="Email" name="email" type="email" autoComplete="email" required defaultValue={v?.email} error={state.errors?.email} />
      <Field
        label="Username"
        name="username"
        autoComplete="username"
        required
        minLength={3}
        maxLength={20}
        defaultValue={v?.username}
        error={state.errors?.username}
        hint="3–20 characters: letters, numbers, underscores. This is public."
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={10}
        error={state.errors?.password}
        hint="At least 10 characters, with a letter and a number."
      />
      <Field
        label="Date of birth"
        name="dateOfBirth"
        type="date"
        required
        max={maxDob}
        defaultValue={v?.dateOfBirth}
        error={state.errors?.dateOfBirth}
        hint="You must be 18 or older. We never show your birthday."
      />
      <label className="flex items-start gap-2.5 text-sm text-muted">
        <input type="checkbox" name="acceptGuidelines" className="mt-0.5 size-4 accent-primary" required />
        <span>
          I am 18+ and agree to the{" "}
          <Link href="/guidelines" target="_blank" className="text-fg underline">
            community guidelines
          </Link>
          .
        </span>
      </label>
      {state.errors?.acceptGuidelines ? <p className="text-xs text-red-300">{state.errors.acceptGuidelines}</p> : null}
      {state.message ? <Alert tone="error">{state.message}</Alert> : null}
      <SubmitButton className="w-full" size="lg" pendingText="Creating account…">
        Create account
      </SubmitButton>
    </form>
  );
}
