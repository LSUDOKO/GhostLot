import { describe, expect, it } from "vitest";
import { pointInBounds } from "@/core/geo";
import { coveredPlaces } from "./places";
import { sheetsNear } from "./sheets-service";

describe("coveredPlaces", () => {
  it("lists every indexed city once, Columbus included", () => {
    const names = coveredPlaces().map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain("Columbus, Ohio");
    expect(names.length).toBeGreaterThan(1);
  });

  it("starts each city on a point that old sheets cover", () => {
    for (const p of coveredPlaces()) {
      expect(
        sheetsNear(p.center, 0).some((s) => pointInBounds(p.center, s.bounds)),
        p.name,
      ).toBe(true);
    }
  });
});
