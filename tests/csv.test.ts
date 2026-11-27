import { describe, expect, it } from "vitest";
import { csvCell, monthLabel, monthRange, toCsv } from "@/lib/domain/csv";

describe("export CSV", () => {
  it("format Excel FR", () => {
    const csv = toCsv(["A", "B"], [[1.25, "x;y"], [true, null]]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('1,25;"x;y"');
    expect(csv).toContain("oui;");
  });
  it("échappe les guillemets et neutralise les formules", () => {
    expect(csvCell('dit "bonjour"')).toBe('"dit ""bonjour"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell(-3)).toBe("-3");
  });
});

describe("mois", () => {
  it("bornes du mois", () => {
    expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthRange("2028-02").to).toBe("2028-02-29");
    expect(() => monthRange("2026-13")).toThrow();
  });
  it("libellé", () => expect(monthLabel("2026-11")).toBe("novembre 2026"));
});
