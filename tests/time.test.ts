import { describe, expect, it } from "vitest";
import { addDays, isBeforeCutoff, minutesUntil, mondayOf, parisDay, parisTime, parisWeekday, shiftHm, weekdayOfDay } from "@/lib/domain/time";

describe("heure de Paris", () => {
  it("donne le jour parisien même quand UTC est encore la veille", () => {
    // 23h30 UTC le 31/12 = 00h30 le 01/01 à Paris (UTC+1)
    expect(parisDay(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
  it("gère l'heure d'été", () => {
    expect(parisTime(new Date("2026-07-01T14:59:00Z"))).toBe("16:59");
    expect(parisWeekday(new Date("2026-07-01T14:59:00Z"))).toBe(3);
  });
  it("heure limite 17h : avant / après", () => {
    expect(isBeforeCutoff("17:00", new Date("2026-11-27T15:59:00Z"))).toBe(true); // 16:59 Paris
    expect(isBeforeCutoff("17:00", new Date("2026-11-27T16:00:00Z"))).toBe(false); // 17:00 Paris
    expect(minutesUntil("17:00", new Date("2026-11-27T15:30:00Z"))).toBe(30);
  });
  it("arithmétique des jours", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(weekdayOfDay("2026-11-27")).toBe(5);
    expect(mondayOf("2026-11-29")).toBe("2026-11-23");
    expect(mondayOf("2026-11-23")).toBe("2026-11-23");
    expect(shiftHm("17:00", -30)).toBe("16:30");
  });
});
