/**
 * Age eligibility. UMingle connects strangers over live video, so the minimum
 * age is 18. NOTE: this is a self-declared date of birth, not identity
 * verification. A real age-assurance provider is required before public launch.
 */
export const MINIMUM_AGE = 18;
export const MAXIMUM_PLAUSIBLE_AGE = 120;

/** Parses a YYYY-MM-DD string as a UTC calendar date. Returns null if invalid. */
export function parseDateOfBirth(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date;
}

/** Whole years between `dob` and `now`, using UTC calendar dates. */
export function ageOn(dob: Date, now: Date = new Date()): number {
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) age--;
  return age;
}

export type AgeCheck =
  | { ok: true; age: number }
  | { ok: false; reason: "invalid" | "future" | "underage" | "implausible" };

export function checkAgeEligibility(dob: Date, now: Date = new Date()): AgeCheck {
  if (Number.isNaN(dob.getTime())) return { ok: false, reason: "invalid" };
  if (dob.getTime() > now.getTime()) return { ok: false, reason: "future" };
  const age = ageOn(dob, now);
  if (age > MAXIMUM_PLAUSIBLE_AGE) return { ok: false, reason: "implausible" };
  if (age < MINIMUM_AGE) return { ok: false, reason: "underage" };
  return { ok: true, age };
}
