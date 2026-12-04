import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { parseModelOutput } from "./schema";
import { HAZARD_CATEGORIES } from "@/core/hazard";

const item = {
  label: "GASOLINE TANK",
  category: "fuel_storage",
  material: "iron",
  stories: null,
  bbox: [10, 20, 30, 40],
  confidence: 0.9,
};

describe("parseModelOutput", () => {
  it("accepts valid JSON, bare or fenced", () => {
    expect(parseModelOutput(JSON.stringify({ items: [item] }))?.items).toHaveLength(1);
    expect(
      parseModelOutput("```json\n" + JSON.stringify({ items: [] }) + "\n```")?.items,
    ).toEqual([]);
  });

  it("rejects output that fails the schema", () => {
    expect(parseModelOutput("not json")).toBeNull();
    expect(
      parseModelOutput(JSON.stringify({ items: [{ ...item, confidence: 2 }] })),
    ).toBeNull();
    expect(
      parseModelOutput(JSON.stringify({ items: [{ ...item, category: "ghost" }] })),
    ).toBeNull();
    expect(
      parseModelOutput(JSON.stringify({ items: [{ ...item, label: "" }] })),
    ).toBeNull();
    expect(parseModelOutput(JSON.stringify([{ ...item, confidence: 2 }]))).toBeNull();
  });

  it("accepts a bare items array (Qwen on Groq drops the wrapper)", () => {
    expect(
      parseModelOutput("```json\n" + JSON.stringify([item]) + "\n```")?.items,
    ).toEqual([item]);
  });

  it("property: never throws, returns null or a schema-valid value", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (s) => {
        const r = parseModelOutput(s);
        if (r === null) return;
        for (const i of r.items) {
          expect(HAZARD_CATEGORIES).toContain(i.category);
          expect(i.confidence).toBeGreaterThanOrEqual(0);
          expect(i.confidence).toBeLessThanOrEqual(1);
        }
      }),
    );
  });
});
