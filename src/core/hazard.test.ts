import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { classifyLabel, HAZARD_CATEGORIES, isHazard } from "./hazard";

describe("classifyLabel", () => {
  it("property: total, every string maps to a known category", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (s) => {
        expect(HAZARD_CATEGORIES).toContain(classifyLabel(s));
      }),
    );
    fc.assert(
      fc.property(fc.string({ unit: "binary", maxLength: 60 }), (s) => {
        expect(HAZARD_CATEGORIES).toContain(classifyLabel(s));
      }),
    );
  });

  it("property: ignores case and surrounding whitespace", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(
          "Gasoline Tank",
          "Gaso.",
          "Auto Repg.",
          "Dyeing & Cleaning",
          "Paint Shop",
          "Fdy.",
          "Tan.",
          "Gas Wks.",
          "Print.",
          "D",
        ),
        fc.string({ unit: fc.constantFrom(" ", "\t", "\n"), maxLength: 4 }),
        (label, pad) => {
          const base = classifyLabel(label);
          expect(classifyLabel(pad + label.toUpperCase() + pad)).toBe(base);
          expect(classifyLabel(label.toLowerCase())).toBe(base);
        },
      ),
    );
  });

  // Labels from the Sanborn legend (.kiro/steering/sanborn-legend.md).
  it.each([
    ["GASOLINE TANK", "fuel_storage"],
    ["Gas. Tk.", "fuel_storage"],
    ["Gaso.", "fuel_storage"],
    ["Oil Ho.", "fuel_storage"],
    ["Fil. Sta.", "gas_station"],
    ["Filling Station", "gas_station"],
    ["Auto Repg.", "auto_repair"],
    ["Garage", "auto_repair"],
    ["Public Gar.", "auto_repair"],
    ["Dyeing & Cleaning", "dry_cleaning"],
    ["Cl'g & Pressing", "dry_cleaning"],
    ["Paint Shop", "paint_varnish"],
    ["Varn. Wks.", "paint_varnish"],
    ["Chemical Works", "chemical_works"],
    ["Fdy.", "foundry_metal"],
    ["Mach. Sh.", "foundry_metal"],
    ["Iron Works", "foundry_metal"],
    ["Tan.", "tannery"],
    ["Tannery", "tannery"],
    ["Gas Wks.", "manufactured_gas_plant"],
    ["Gas Works", "manufactured_gas_plant"],
    ["Print.", "printing"],
    ["Printing", "printing"],
    ["Freight Depot", "rail_yard"],
    ["R.R. Yard", "rail_yard"],
    ["D", "none"],
    ["S", "none"],
    ["Bank & Offs.", "none"],
    ["Cistern", "none"],
    ["", "none"],
  ])("%s -> %s", (label, category) => {
    expect(classifyLabel(label)).toBe(category);
  });

  it("isHazard is false only for none", () => {
    for (const c of HAZARD_CATEGORIES) expect(isHazard(c)).toBe(c !== "none");
  });
});
