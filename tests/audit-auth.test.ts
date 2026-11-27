import { describe, expect, it } from "vitest";
import { canonicalJson, computeAuditHash, GENESIS_HASH, verifyChain } from "@/lib/domain/audit-hash";
import { canAccess, rolesFor } from "@/lib/auth-rules";

describe("journal d'audit chaîné", () => {
  const e1 = { at: "2026-11-27T16:00:00.000Z", actorId: "u1", action: "DECLARATION", entity: "PickupDeclaration", entityId: "d1", payload: { kg: 3 } };
  const e2 = { ...e1, entityId: "d2", payload: { kg: 5 } };

  it("JSON canonique indépendant de l'ordre des clés", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(canonicalJson({ a: { c: 3, d: 2 }, b: 1 }));
  });

  it("une chaîne valide se vérifie", () => {
    const h1 = computeAuditHash(GENESIS_HASH, e1);
    const h2 = computeAuditHash(h1, e2);
    expect(verifyChain([{ ...e1, prevHash: GENESIS_HASH, hash: h1 }, { ...e2, prevHash: h1, hash: h2 }])).toBe(-1);
  });

  it("une altération est détectée", () => {
    const h1 = computeAuditHash(GENESIS_HASH, e1);
    const h2 = computeAuditHash(h1, e2);
    const tampered = { ...e1, payload: { kg: 30 } };
    expect(verifyChain([{ ...tampered, prevHash: GENESIS_HASH, hash: h1 }, { ...e2, prevHash: h1, hash: h2 }])).toBe(0);
  });
});

describe("règles d'accès par rôle", () => {
  it("chemins publics", () => {
    expect(rolesFor("/connexion")).toBeNull();
    expect(canAccess("/", undefined)).toBe(true);
  });
  it("chaque espace est réservé à son rôle", () => {
    expect(canAccess("/boulangerie", "BAKERY")).toBe(true);
    expect(canAccess("/boulangerie/historique", "COLLECTOR")).toBe(false);
    expect(canAccess("/collecteur/arret/1", "COLLECTOR")).toBe(true);
    expect(canAccess("/admin/boulangeries", "BAKERY")).toBe(false);
    expect(canAccess("/admin", "ADMIN")).toBe(true);
    expect(canAccess("/api/admin/export", undefined)).toBe(false);
  });
  it("pas de faux positif sur un préfixe", () => {
    expect(rolesFor("/administration")).toBeNull();
  });
});
