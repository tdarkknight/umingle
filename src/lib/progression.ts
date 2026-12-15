/**
 * XP and level math. Pure functions so the server and UI agree.
 *
 * XP needed to go from level L to L+1 = 100 * L^1.5 (rounded).
 * Level 1 -> 2 needs 100 XP, 9 -> 10 needs 2700 XP.
 */
export const MAX_LEVEL = 100;

export function xpToNextLevel(level: number): number {
  if (!Number.isInteger(level) || level < 1) throw new RangeError("level must be an integer >= 1");
  return Math.round(100 * Math.pow(level, 1.5));
}

/** Total lifetime XP required to reach `level`. Level 1 = 0 XP. */
export function totalXpForLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) total += xpToNextLevel(l);
  return total;
}

export type LevelProgress = {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  /** 0..1 */
  ratio: number;
  isMaxLevel: boolean;
};

export function levelFromXp(totalXp: number): LevelProgress {
  const xp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let remaining = xp;
  while (level < MAX_LEVEL && remaining >= xpToNextLevel(level)) {
    remaining -= xpToNextLevel(level);
    level++;
  }
  if (level >= MAX_LEVEL) {
    return { level: MAX_LEVEL, xpIntoLevel: 0, xpForNextLevel: 0, ratio: 1, isMaxLevel: true };
  }
  const next = xpToNextLevel(level);
  return { level, xpIntoLevel: remaining, xpForNextLevel: next, ratio: remaining / next, isMaxLevel: false };
}
