"use client";
import { useActionState } from "react";
import { updateProfileAction } from "./actions";
import { Field } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Alert } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/input";

type Props = { username: string; bio: string; profileVisibility: "PUBLIC" | "PRIVATE" };

export function ProfileForm(initial: Props) {
  const [state, action] = useActionState(updateProfileAction, {});
  const v = { ...initial, ...state.values } as Record<string, string>;
  return (
    <form action={action} className="space-y-4" noValidate>
      <Field label="Username" name="username" required minLength={3} maxLength={20} defaultValue={v.username} error={state.errors?.username} />
      <div className="space-y-1.5">
        <Label htmlFor="field-bio">Bio</Label>
        <Textarea id="field-bio" name="bio" maxLength={160} defaultValue={v.bio} aria-invalid={state.errors?.bio ? true : undefined} placeholder="A line about you (optional)" />
        {state.errors?.bio ? <p className="text-xs text-red-300">{state.errors.bio}</p> : null}
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Profile visibility</legend>
        <label className="flex items-start gap-2.5 text-sm">
          <input type="radio" name="profileVisibility" value="PUBLIC" defaultChecked={v.profileVisibility === "PUBLIC"} className="mt-0.5 accent-primary" />
          <span>
            Public <span className="block text-xs text-muted">Anyone can see your level, stats and badges. You appear on leaderboards.</span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-sm">
          <input type="radio" name="profileVisibility" value="PRIVATE" defaultChecked={v.profileVisibility === "PRIVATE"} className="mt-0.5 accent-primary" />
          <span>
            Private <span className="block text-xs text-muted">Only your username is visible. You are hidden from leaderboards.</span>
          </span>
        </label>
      </fieldset>
      {state.message ? <Alert tone={state.success ? "success" : "error"}>{state.message}</Alert> : null}
      <SubmitButton pendingText="Saving…">Save profile</SubmitButton>
    </form>
  );
}
