/** All daily features (missions, streaks, caps, daily leaderboard) reset at 00:00 UTC. */
export function utcDay(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * 86_400_000);
}

/** Monday 00:00 UTC of the current week. */
export function utcWeekStart(d = new Date()) {
  const day = utcDay(d);
  const dow = (day.getUTCDay() + 6) % 7; // Monday = 0
  return addDays(day, -dow);
}

export function sameUtcDay(a: Date, b: Date) {
  return utcDay(a).getTime() === utcDay(b).getTime();
}

/** Streak to display: it is broken if the last active day is before yesterday. */
export function effectiveStreak(current: number, lastActiveDay: Date | null, now = new Date()) {
  if (!lastActiveDay) return 0;
  const diff = (utcDay(now).getTime() - utcDay(lastActiveDay).getTime()) / 86_400_000;
  return diff <= 1 ? current : 0;
}

/** Next streak value after being active on `today`. */
export function nextStreak(current: number, lastActiveDay: Date | null, today: Date) {
  if (!lastActiveDay) return 1;
  const diff = (utcDay(today).getTime() - utcDay(lastActiveDay).getTime()) / 86_400_000;
  if (diff <= 0) return current;
  if (diff === 1) return current + 1;
  return 1;
}
