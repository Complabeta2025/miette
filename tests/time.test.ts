import { describe, expect, it } from "vitest";
import { addDays, isBeforeCutoff, minutesUntil, mondayOf, parisDay, parisTime, parisWeekday, shiftHm, weekdayOfDay } from "@/lib/domain/time";

import { needsReminder } from "@/lib/domain/reminders";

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
  it("changement d'heure : l'heure limite 17 h et le rappel suivent l'heure de Paris, pas l'UTC", () => {
    // Passage à l'heure d'été : dimanche 29 mars 2026, 02:00 → 03:00 (UTC+2 ensuite)
    expect(parisTime(new Date("2026-03-28T16:00:00Z"))).toBe("17:00"); // veille : UTC+1
    expect(parisTime(new Date("2026-03-29T15:00:00Z"))).toBe("17:00"); // jour même : UTC+2
    expect(isBeforeCutoff("17:00", new Date("2026-03-29T14:59:00Z"))).toBe(true);
    expect(isBeforeCutoff("17:00", new Date("2026-03-29T15:00:00Z"))).toBe(false);
    // Retour à l'heure d'hiver : dimanche 25 octobre 2026, 03:00 → 02:00
    expect(parisTime(new Date("2026-10-24T15:00:00Z"))).toBe("17:00"); // veille : UTC+2
    expect(parisTime(new Date("2026-10-25T16:00:00Z"))).toBe("17:00"); // jour même : UTC+1
    expect(isBeforeCutoff("17:00", new Date("2026-10-25T15:59:00Z"))).toBe(true);
    expect(needsReminder({ cutoff: "17:00", reminderMinutes: 30, now: new Date("2026-10-25T15:40:00Z"), declared: false, closedToday: false, alreadySent: false })).toBe(true);
    expect(needsReminder({ cutoff: "17:00", reminderMinutes: 30, now: new Date("2026-10-25T15:20:00Z"), declared: false, closedToday: false, alreadySent: false })).toBe(false);
  });
  it("arithmétique des jours", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(weekdayOfDay("2026-11-27")).toBe(5);
    expect(mondayOf("2026-11-29")).toBe("2026-11-23");
    expect(mondayOf("2026-11-23")).toBe("2026-11-23");
    expect(shiftHm("17:00", -30)).toBe("16:30");
  });
});
