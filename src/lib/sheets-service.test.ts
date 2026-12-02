import { describe, expect, it } from "vitest";
import { loadSheetIndex } from "./sheet-index";
import { sheetsAt } from "./sheets-service";

// Uses the real committed index built from OldInsuranceMaps.net public pages.
describe("sheet index (real Columbus data)", () => {
  it("validates and contains only editions from 1930 or earlier", () => {
    const index = loadSheetIndex();
    expect(index.sheets.length).toBeGreaterThan(100);
    expect(index.sheets.every((s) => s.year <= 1930)).toBe(true);
    expect(index.attribution).toBe("OldInsuranceMaps; LOC");
  });

  it("finds 1921/1922 sheets at 1 S High St, Columbus (Census Geocoder point)", () => {
    const r = sheetsAt([-83.000704785988, 39.96216079065]);
    expect(r.sheets.length).toBeGreaterThan(0);
    expect(r.editions.some((y) => y === 1921 || y === 1922)).toBe(true);
    expect(r.nearest).toBeNull();
  });

  it("overlays every covering sheet plus neighbours within 300 m, pre-1931 only", () => {
    const r = sheetsAt([-83.000704785988, 39.96216079065]);
    const ids = new Set(r.overlaySheets.map((s) => s.id));
    for (const s of r.sheets) expect(ids.has(s.id)).toBe(true);
    expect(r.overlaySheets.length).toBeGreaterThanOrEqual(r.sheets.length);
    expect(r.overlaySheets.every((s) => s.year <= 1930)).toBe(true);
    for (const s of r.overlaySheets) {
      if (s.alignmentErrorMeters !== null)
        expect(s.alignmentErrorMeters).toBeGreaterThanOrEqual(0);
    }
  });

  it("returns no coverage and a nearest area for a point in Cleveland", () => {
    const r = sheetsAt([-81.6944, 41.4993]);
    expect(r.sheets).toEqual([]);
    expect(r.nearest).not.toBeNull();
    expect(r.nearest!.distanceMeters).toBeGreaterThan(100_000);
  });
});
