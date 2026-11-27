import { describe, expect, it } from "vitest";
import { toKg } from "@/lib/domain/conversion";
import { co2Avoided } from "@/lib/domain/co2";

describe("conversion pièces → kg", () => {
  it("garde les kg tels quels", () => expect(toKg(3.24, "KG", "PAIN")).toBe(3.2));
  it("convertit les pièces selon la catégorie", () => {
    expect(toKg(10, "PIECES", "PAIN")).toBe(2.5);
    expect(toKg(20, "PIECES", "VIENNOISERIE", { VIENNOISERIE: 0.05 })).toBe(1);
  });
  it("refuse les valeurs négatives", () => expect(toKg(-2, "KG", "PAIN")).toBe(0));
});

describe("CO2 évité", () => {
  const s = { co2PerKgFood: 2, co2PerKmVeloCargo: 0, co2PerKmUtilitaire: 0.05 };
  it("vélo-cargo : pas d'émission transport", () => expect(co2Avoided(50, 10, "VELO_CARGO", s)).toBe(100));
  it("utilitaire : déduit les émissions", () => expect(co2Avoided(50, 10, "UTILITAIRE_ELEC", s)).toBe(99.5));
});
