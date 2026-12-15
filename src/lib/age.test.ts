import { describe, expect, it } from "vitest";
import { ageOn, checkAgeEligibility, parseDateOfBirth } from "./age";

const d = (s: string) => parseDateOfBirth(s)!;

describe("parseDateOfBirth", () => {
  it("parses valid dates", () => {
    expect(d("2000-02-29").toISOString()).toBe("2000-02-29T00:00:00.000Z");
  });
  it("rejects impossible or malformed dates", () => {
    expect(parseDateOfBirth("2001-02-29")).toBeNull();
    expect(parseDateOfBirth("2000-13-01")).toBeNull();
    expect(parseDateOfBirth("01/02/2000")).toBeNull();
    expect(parseDateOfBirth("")).toBeNull();
  });
});

describe("age eligibility (18+)", () => {
  const now = d("2026-12-15");

  it("turns 18 on the birthday, not the day before", () => {
    expect(checkAgeEligibility(d("2008-12-15"), now)).toEqual({ ok: true, age: 18 });
    expect(checkAgeEligibility(d("2008-12-16"), now)).toEqual({ ok: false, reason: "underage" });
  });

  it("handles leap-day birthdays", () => {
    expect(ageOn(d("2008-02-29"), d("2026-02-28"))).toBe(17);
    expect(ageOn(d("2008-02-29"), d("2026-03-01"))).toBe(18);
  });

  it("rejects future and implausible dates", () => {
    expect(checkAgeEligibility(d("2030-01-01"), now)).toEqual({ ok: false, reason: "future" });
    expect(checkAgeEligibility(d("1850-01-01"), now)).toEqual({ ok: false, reason: "implausible" });
  });
});
