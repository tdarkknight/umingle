import { describe, expect, it } from "vitest";
import { effectiveStreak, nextStreak, utcDay, utcWeekStart } from "./time";

const d = (s: string) => new Date(s);

describe("UTC day helpers", () => {
  it("truncates to UTC midnight", () => {
    expect(utcDay(d("2026-12-15T23:59:59Z")).toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });
  it("weeks start on Monday", () => {
    expect(utcWeekStart(d("2026-12-15T10:00:00Z")).toISOString()).toBe("2026-12-14T00:00:00.000Z"); // Tue -> Mon
    expect(utcWeekStart(d("2026-12-20T10:00:00Z")).toISOString()).toBe("2026-12-14T00:00:00.000Z"); // Sun -> Mon
    expect(utcWeekStart(d("2026-12-14T00:00:00Z")).toISOString()).toBe("2026-12-14T00:00:00.000Z");
  });
});

describe("streaks", () => {
  const today = d("2026-12-15T12:00:00Z");
  it("starts, continues, holds and resets", () => {
    expect(nextStreak(0, null, today)).toBe(1);
    expect(nextStreak(4, d("2026-12-14T00:00:00Z"), today)).toBe(5);
    expect(nextStreak(4, d("2026-12-15T00:00:00Z"), today)).toBe(4);
    expect(nextStreak(4, d("2026-12-12T00:00:00Z"), today)).toBe(1);
  });
  it("shows a broken streak as 0", () => {
    expect(effectiveStreak(4, d("2026-12-14T00:00:00Z"), today)).toBe(4);
    expect(effectiveStreak(4, d("2026-12-13T00:00:00Z"), today)).toBe(0);
    expect(effectiveStreak(4, null, today)).toBe(0);
  });
});
