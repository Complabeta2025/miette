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

import { basketCategory, composeBasket } from "@/lib/domain/baskets";

describe("composition d'un panier à publier", () => {
  it("détaille le contenu par catégorie et résume la quantité", () => {
    const r = composeBasket([{ category: "PAIN", qty: 2, unit: "KG" }, { category: "VIENNOISERIE", qty: 6, unit: "PIECES" }], "", "À retirer au comptoir.");
    expect(r.title).toBe("Panier pain et viennoiseries");
    expect(r.quantity).toBe("2 kg de pain · 6 viennoiseries");
    expect(r.contents).toBe("Pain : 2 kg\nViennoiseries : 6 pièces\n\nÀ retirer au comptoir.");
  });
  it("respecte les limites du service (nom 80, quantité 60, contenu 1000) et garde le nom saisi", () => {
    const four = composeBasket([{ category: "PAIN", qty: 12.5, unit: "KG" }, { category: "VIENNOISERIE", qty: 120, unit: "PIECES" }, { category: "PATISSERIE", qty: 45, unit: "PIECES" }, { category: "AUTRE", qty: 30, unit: "PIECES" }], "Mon panier", "x".repeat(3000));
    expect(four.title).toBe("Mon panier");
    expect(four.quantity.length).toBeLessThanOrEqual(60);
    expect(four.contents.length).toBeLessThanOrEqual(1000);
    expect(composeBasket([{ category: "PAIN", qty: 1, unit: "KG" }], "a".repeat(200), "").title.length).toBe(80);
  });
  it("choisit l'assiette d'un ancien panier d'après son texte", () => {
    expect(basketCategory("8 croissants")).toBe("VIENNOISERIE");
    expect(basketCategory("Tartelettes et éclairs")).toBe("PATISSERIE");
    expect(basketCategory("3 baguettes")).toBe("PAIN");
    expect(basketCategory("Quiches du jour")).toBe("AUTRE");
  });
});

import { isPickupCodeFormat, newPickupCode, normalizePickupCode, PICKUP_CODE_ALPHABET } from "@/lib/domain/basket-code";
import { parseBasketLines } from "@/lib/domain/baskets";

describe("parseBasketLines et fins de ligne Windows", () => {
  it("relit un contenu enregistré avec des retours chariot (champ texte du navigateur)", () => {
    expect(parseBasketLines("Pain : 2,5 kg\r\nViennoiseries : 3 pièces\r\n\r\nSonner")).toEqual({
      lines: [{ category: "PAIN", qty: 2.5, unit: "KG" }, { category: "VIENNOISERIE", qty: 3, unit: "PIECES" }],
      note: "Sonner",
    });
  });
});

describe("code de retrait à 4 caractères", () => {
  it("n'utilise que des caractères qui ne se ressemblent pas", () => {
    for (const c of "O0I1LS8Z") expect(PICKUP_CODE_ALPHABET).not.toContain(c);
    expect(new Set(PICKUP_CODE_ALPHABET).size).toBe(PICKUP_CODE_ALPHABET.length);
  });
  it("génère toujours 4 caractères valides et ne favorise aucun caractère", () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 20_000; i++) {
      const code = newPickupCode();
      expect(code).toMatch(new RegExp(`^[${PICKUP_CODE_ALPHABET}]{4}$`));
      for (const c of code) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    const expected = (20_000 * 4) / PICKUP_CODE_ALPHABET.length;
    for (const n of counts.values()) expect(Math.abs(n - expected) / expected).toBeLessThan(0.1);
    expect(counts.size).toBe(PICKUP_CODE_ALPHABET.length);
  });
  it("accepte la saisie en minuscules, avec espaces ou tirets, et les anciens codes à 10 caractères", () => {
    expect(normalizePickupCode(" k7m-4 ")).toBe("K7M4");
    expect(isPickupCodeFormat("K7M4")).toBe(true);
    expect(isPickupCodeFormat("A1B2C3D4E5")).toBe(true); // ancien code, encore valable pour les réservations en cours
    for (const bad of ["K7M", "K7M45", "K0M4", "KIM4", "K7M!", "", "A1B2C3D4E"]) expect(isPickupCodeFormat(bad)).toBe(false);
  });
});

describe("relecture d'un panier pour le modifier", () => {
  it("retrouve produits, quantités et note exactement comme ils ont été saisis", () => {
    const lines = [{ category: "PAIN" as const, qty: 2.5, unit: "KG" as const }, { category: "VIENNOISERIE" as const, qty: 12, unit: "PIECES" as const }, { category: "AUTRE" as const, qty: 1, unit: "PIECES" as const }];
    const { contents } = composeBasket(lines, "", "À retirer au comptoir.\nSonner deux fois.");
    expect(parseBasketLines(contents)).toEqual({ lines, note: "À retirer au comptoir.\nSonner deux fois." });
  });
  it("un ancien panier en texte libre devient une simple note", () => {
    expect(parseBasketLines("Pain de campagne et baguettes du jour.\nÀ retirer au comptoir.")).toEqual({ lines: [], note: "Pain de campagne et baguettes du jour.\nÀ retirer au comptoir." });
  });
});
