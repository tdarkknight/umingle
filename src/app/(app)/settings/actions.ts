"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { fieldErrors, profileSchema } from "@/lib/validation/auth";
import { getCurrentUser } from "@/server/auth/current-user";
import { destroyAllSessionsForUser } from "@/server/auth/session";
import { updateProfile } from "@/server/services/accounts";
import { rateLimit } from "@/server/rate-limit";

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const values = {
    username: String(formData.get("username") ?? ""),
    bio: String(formData.get("bio") ?? ""),
    profileVisibility: String(formData.get("profileVisibility") ?? "PUBLIC"),
  };
  if (!rateLimit(`profile:${user.id}`, 20, 60 * 60_000).ok) {
    return { message: "You're changing your profile too often. Try again later.", values };
  }
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const result = await updateProfile(user.id, parsed.data);
  if (!result.ok) return { errors: result.errors, values };

  revalidatePath("/", "layout");
  return { success: true, message: "Profile saved.", values };
}

export async function signOutEverywhereAction() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await destroyAllSessionsForUser(user.id);
  redirect("/login");
}
