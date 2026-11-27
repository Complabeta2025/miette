import { describe, expect, it } from "vitest";
import { bakerySchema, formToObject, userSchema } from "@/lib/validation/admin";

function fd(entries: [string, string][]) {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return f;
}

describe("validation admin", () => {
  const base: [string, string][] = [
    ["name", "Boulangerie X"], ["address", "1 rue Oberkampf"], ["postalCode", "75011"], ["city", "Paris"],
    ["lat", "48,86"], ["lng", "2.37"], ["contactName", ""], ["phone", ""], ["email", ""],
    ["pickupWindowStart", "17:30"], ["pickupWindowEnd", "19:30"], ["declarationCutoff", "17:00"], ["avgDailyProductionKg", ""],
  ];
  it("accepte une boulangerie valide (virgule décimale, jours multiples)", () => {
    const r = bakerySchema.safeParse(formToObject(fd([...base, ["closedDays", "0"], ["closedDays", "3"]]), ["closedDays"]));
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.lat).toBe(48.86);
      expect(r.data.closedDays).toEqual([0, 3]);
      expect(r.data.email).toBeNull();
      expect(r.data.avgDailyProductionKg).toBeNull();
    }
  });
  it("refuse un code postal ou une heure invalides", () => {
    expect(bakerySchema.safeParse(formToObject(fd(base.map(([k, v]) => [k, k === "postalCode" ? "7501" : v])), ["closedDays"])).success).toBe(false);
    expect(bakerySchema.safeParse(formToObject(fd(base.map(([k, v]) => [k, k === "declarationCutoff" ? "25:00" : v])), ["closedDays"])).success).toBe(false);
  });
  it("un compte boulangerie doit être rattaché", () => {
    const u = { name: "A B", email: "a@b.fr", role: "BAKERY", password: "12345678", bakeryId: "" };
    expect(userSchema.safeParse(u).success).toBe(false);
    expect(userSchema.safeParse({ ...u, bakeryId: "abc" }).success).toBe(true);
    expect(userSchema.safeParse({ ...u, role: "ADMIN" }).success).toBe(true);
  });
});
