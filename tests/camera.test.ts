import { describe, expect, it } from "vitest";
import { cameraConstraints, CAMERA_PROBLEM_TEXT, classifyCameraError, fitWithin, photoFileName } from "@/lib/client/camera-core";

describe("erreurs de caméra", () => {
  it.each([
    ["NotAllowedError", "denied"],
    ["PermissionDeniedError", "denied"],
    ["SecurityError", "denied"],
    ["NotFoundError", "no-camera"],
    ["OverconstrainedError", "no-camera"],
    ["NotReadableError", "busy"],
    ["AbortError", "busy"],
    ["TypeError", "other"],
  ])("%s → %s", (name, expected) => {
    expect(classifyCameraError({ name })).toBe(expected);
  });
  it("tolère une valeur inattendue", () => {
    expect(classifyCameraError(null)).toBe("other");
    expect(classifyCameraError("boom")).toBe("other");
  });
  it("chaque problème a un texte d'explication en français", () => {
    for (const k of Object.keys(CAMERA_PROBLEM_TEXT) as (keyof typeof CAMERA_PROBLEM_TEXT)[]) {
      expect(CAMERA_PROBLEM_TEXT[k].title.length).toBeGreaterThan(10);
      expect(CAMERA_PROBLEM_TEXT[k].help.length).toBeGreaterThan(20);
    }
  });
});

describe("réglages et dimensions", () => {
  it("ne demande jamais le micro", () => {
    expect(cameraConstraints("environment").audio).toBe(false);
  });
  it("réduit la photo sans jamais l'agrandir", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1280, height: 960 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 960, height: 1280 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(0, 10)).toEqual({ width: 0, height: 0 });
  });
  it("nomme le fichier avec la date seulement", () => {
    expect(photoFileName(new Date(2026, 10, 28, 17, 5, 9))).toBe("photo-20261128-170509.jpg");
  });
});
