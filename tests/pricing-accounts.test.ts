import { describe, expect, it } from "vitest";
import { centsToInput, formatEuros, lineTotalCents, parseEuros } from "@/lib/domain/pricing";
import { hashToken, isTokenUsable, newResetToken } from "@/lib/domain/tokens";
import { declarationSchema, resetSchema, signupSchema } from "@/lib/validation/declaration";

describe("prix", () => {
  it("lit les montants saisis à la française", () => {
    expect(parseEuros("2,50")).toBe(250);
    expect(parseEuros("2.5")).toBe(250);
    expect(parseEuros(" 12 € ")).toBe(1200);
    expect(parseEuros("")).toBeNull();
    expect(parseEuros("abc")).toBeNull();
    expect(parseEuros("-1")).toBeNull();
  });
  it("calcule le montant au centime près", () => {
    expect(lineTotalCents(3.5, 400)).toBe(1400);
    expect(lineTotalCents(12, 50)).toBe(600);
    expect(lineTotalCents(0.333, 100)).toBe(33);
  });
  it("affiche en euros", () => {
    expect(formatEuros(1250).replace(/\s/g, " ")).toBe("12,50 €");
    expect(centsToInput(250)).toBe("2,50");
    expect(centsToInput(null)).toBe("");
  });
});

describe("déclaration : don ou vente", () => {
  const item = { category: "VIENNOISERIE", qty: 12, unit: "PIECES" };
  it("un don n'a pas de prix (même s'il en est envoyé un)", () => {
    const r = declarationSchema.safeParse({ nothing: false, items: [{ ...item, mode: "DON", unitPriceCents: 50 }] });
    expect(r.success).toBe(true);
    if (r.success && !r.data.nothing) expect(r.data.items[0].unitPriceCents).toBeNull();
  });
  it("une vente exige un prix", () => {
    expect(declarationSchema.safeParse({ nothing: false, items: [{ ...item, mode: "VENTE" }] }).success).toBe(false);
    expect(declarationSchema.safeParse({ nothing: false, items: [{ ...item, mode: "VENTE", unitPriceCents: 50 }] }).success).toBe(true);
  });
  it("le mode par défaut est le don (anciennes versions de l'appli)", () => {
    const r = declarationSchema.safeParse({ nothing: false, items: [item] });
    expect(r.success).toBe(true);
    if (r.success && !r.data.nothing) expect(r.data.items[0].mode).toBe("DON");
  });
});

describe("jetons de réinitialisation", () => {
  it("seule l'empreinte est stockée et elle est stable", () => {
    const { token, hash } = newResetToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(hash).toBe(hashToken(token));
    expect(hash).not.toContain(token);
  });
  it("expiré ou déjà utilisé : refusé", () => {
    const now = new Date("2026-11-28T10:00:00Z");
    expect(isTokenUsable({ expiresAt: new Date("2026-11-28T10:30:00Z"), usedAt: null }, now)).toBe(true);
    expect(isTokenUsable({ expiresAt: new Date("2026-11-28T09:59:00Z"), usedAt: null }, now)).toBe(false);
    expect(isTokenUsable({ expiresAt: new Date("2026-11-28T10:30:00Z"), usedAt: now }, now)).toBe(false);
  });
});

describe("inscription et nouveau mot de passe", () => {
  const ok = { bakeryName: "Au Bon Grain", address: "3 rue Keller", postalCode: "75011", city: "Paris", contactName: "Léa M.", email: "Lea@Exemple.fr", password: "motdepasse", terms: "on" };
  it("accepte une inscription complète (email normalisé)", () => {
    const r = signupSchema.safeParse(ok);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.email).toBe("lea@exemple.fr");
  });
  it("refuse sans acceptation des CGU, mot de passe court ou code postal invalide", () => {
    expect(signupSchema.safeParse({ ...ok, terms: undefined }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, password: "court" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, postalCode: "7501" }).success).toBe(false);
  });
  it("les deux mots de passe doivent correspondre", () => {
    const token = "x".repeat(43);
    expect(resetSchema.safeParse({ token, password: "motdepasse", confirm: "motdepasse" }).success).toBe(true);
    expect(resetSchema.safeParse({ token, password: "motdepasse", confirm: "autrechose" }).success).toBe(false);
  });
});

import { cashDueCents, roundCents } from "@/lib/domain/pricing";

describe("règlement en espèces (centimes)", () => {
  it("arrondit au centime, la moitié vers le haut, sans erreur binaire", () => {
    expect(roundCents(587.5)).toBe(588);
    expect(lineTotalCents(2.35, 250)).toBe(588); // 587,4999… en virgule flottante
    expect(lineTotalCents(1.1, 100)).toBe(110);
  });
  it("au kg pesé pour une ligne au kg, aux pièces prises pour une ligne à la pièce, don à zéro", () => {
    const due = cashDueCents([
      { mode: "VENTE", unit: "KG", unitPriceCents: 250, actualKg: 3.2, piecesTaken: null }, // 8,00 €
      { mode: "VENTE", unit: "PIECES", unitPriceCents: 90, actualKg: 1.9, piecesTaken: 7 }, // 6,30 €
      { mode: "DON", unit: "KG", unitPriceCents: null, actualKg: 5, piecesTaken: null }, // 0
    ]);
    expect(due).toBe(800 + 630);
  });
  it("une collecte partielle ne facture que ce qui est pris", () => {
    expect(cashDueCents([{ mode: "VENTE", unit: "PIECES", unitPriceCents: 90, actualKg: 0.5, piecesTaken: 2 }])).toBe(180);
    expect(cashDueCents([{ mode: "VENTE", unit: "KG", unitPriceCents: 250, actualKg: 0, piecesTaken: null }])).toBe(0);
  });
});

describe("déclaration en pièces", () => {
  const item = (qty: number, unit: "KG" | "PIECES") => ({ nothing: false, items: [{ category: "VIENNOISERIE", qty, unit, mode: "DON" }] });
  it("refuse des pièces fractionnaires, accepte des kilos décimaux", () => {
    expect(declarationSchema.safeParse(item(2.5, "PIECES")).success).toBe(false);
    expect(declarationSchema.safeParse(item(12, "PIECES")).success).toBe(true);
    expect(declarationSchema.safeParse(item(2.5, "KG")).success).toBe(true);
  });
});
