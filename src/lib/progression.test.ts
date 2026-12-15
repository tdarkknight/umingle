import { describe, expect, it } from "vitest";
import { levelFromXp, totalXpForLevel, xpToNextLevel, MAX_LEVEL } from "./progression";

describe("progression", () => {
  it("starts at level 1 with 0 XP", () => {
    expect(levelFromXp(0)).toMatchObject({ level: 1, xpIntoLevel: 0, xpForNextLevel: 100, ratio: 0 });
  });

  it("levels up exactly at the threshold", () => {
    expect(levelFromXp(99).level).toBe(1);
    expect(levelFromXp(100)).toMatchObject({ level: 2, xpIntoLevel: 0 });
  });

  it("is consistent with totalXpForLevel", () => {
    for (const level of [2, 5, 10, 37]) {
      expect(levelFromXp(totalXpForLevel(level)).level).toBe(level);
      expect(levelFromXp(totalXpForLevel(level) - 1).level).toBe(level - 1);
    }
  });

  it("treats negative and fractional XP safely", () => {
    expect(levelFromXp(-50).level).toBe(1);
    expect(levelFromXp(150.9).xpIntoLevel).toBe(50);
  });

  it("caps at MAX_LEVEL", () => {
    expect(levelFromXp(Number.MAX_SAFE_INTEGER)).toMatchObject({ level: MAX_LEVEL, isMaxLevel: true, ratio: 1 });
  });

  it("rejects invalid levels", () => {
    expect(() => xpToNextLevel(0)).toThrow(RangeError);
  });
});
