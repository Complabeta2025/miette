import { describe, expect, it } from "vitest";
import { trendPct, unsoldRate, weeklyTotals } from "@/lib/domain/stats";
import { needsReminder } from "@/lib/domain/reminders";
import { declarationSchema } from "@/lib/validation/declaration";

describe("statistiques boulangerie", () => {
  it("agrège par semaine (lundi)", () => {
    const rows = [
      { day: "2026-11-23", kg: 5 }, // lundi
      { day: "2026-11-27", kg: 3 }, // vendredi même semaine
      { day: "2026-11-22", kg: 4 }, // dimanche semaine précédente
    ];
    expect(weeklyTotals(rows, "2026-11-27", 2)).toEqual([
      { week: "2026-11-16", kg: 4 },
      { week: "2026-11-23", kg: 8 },
    ]);
  });
  it("tendance et taux d'invendus", () => {
    expect(trendPct(110, 100)).toBe(10);
    expect(trendPct(5, 0)).toBeNull();
    expect(unsoldRate(12, 100)).toBe(12);
    expect(unsoldRate(12, null)).toBeNull();
  });
});

describe("rappels", () => {
  const base = { cutoff: "17:00", reminderMinutes: 30, declared: false, closedToday: false, alreadySent: false };
  it("dans la fenêtre H-30 → rappel", () => {
    expect(needsReminder({ ...base, now: new Date("2026-11-27T15:40:00Z") })).toBe(true); // 16:40 Paris
  });
  it("trop tôt, après la limite, déjà déclaré, fermé ou déjà envoyé → pas de rappel", () => {
    expect(needsReminder({ ...base, now: new Date("2026-11-27T15:00:00Z") })).toBe(false);
    expect(needsReminder({ ...base, now: new Date("2026-11-27T16:05:00Z") })).toBe(false);
    const t = new Date("2026-11-27T15:40:00Z");
    expect(needsReminder({ ...base, now: t, declared: true })).toBe(false);
    expect(needsReminder({ ...base, now: t, closedToday: true })).toBe(false);
    expect(needsReminder({ ...base, now: t, alreadySent: true })).toBe(false);
  });
});

describe("validation de la déclaration", () => {
  it("accepte rien à déclarer", () => expect(declarationSchema.safeParse({ nothing: true }).success).toBe(true));
  it("refuse une liste vide ou une catégorie en double", () => {
    expect(declarationSchema.safeParse({ nothing: false, items: [] }).success).toBe(false);
    const dup = { nothing: false, items: [{ category: "PAIN", qty: 1, unit: "KG" }, { category: "PAIN", qty: 2, unit: "KG" }] };
    expect(declarationSchema.safeParse(dup).success).toBe(false);
  });
  it("refuse une quantité négative ou une catégorie inconnue", () => {
    expect(declarationSchema.safeParse({ nothing: false, items: [{ category: "PAIN", qty: -1, unit: "KG" }] }).success).toBe(false);
    expect(declarationSchema.safeParse({ nothing: false, items: [{ category: "PIZZA", qty: 1, unit: "KG" }] }).success).toBe(false);
  });
});
