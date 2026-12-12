import { describe, expect, it } from "vitest";
import { DISCLAIMER } from "./disclaimer";
import { buildLotReport } from "./report";

describe("buildLotReport", () => {
  const base = {
    address: "1 S High St <Columbus>",
    editions: [1887, 1922],
    generatedAt: new Date("2026-12-12T00:00:00Z"),
  };

  it("lists score, past uses, EPA records and the disclaimer, escaping text", () => {
    const html = buildLotReport({
      ...base,
      score: {
        score: 72,
        level: "haunted",
        reasons: [
          {
            id: "a",
            label: "Gasoline",
            category: "gas_station",
            distanceMeters: 0,
            years: [1887, 1922],
            confidence: 0.9,
            epaMatch: null,
            points: 60,
          },
        ],
      },
      epa: [
        {
          id: "e",
          program: "LUST",
          name: "Old Garage",
          address: "3 S High St",
          status: "closed",
          lat: 0,
          lon: 0,
          url: "https://example.gov/e",
          locationApproximate: false,
          distanceMeters: 40,
        },
      ],
    });
    expect(html).toContain("72 / 100");
    expect(html).toContain("“Gasoline”), on the lot, 1887–1922");
    expect(html).toContain("Old Garage");
    expect(html).toContain("40 m away");
    expect(html).toContain("1887–1922 (2 editions)");
    expect(html).toContain(DISCLAIMER);
    expect(html).toContain("&lt;Columbus&gt;");
    expect(html).not.toContain("<Columbus>");
  });

  it("says so when there is no score or EPA record", () => {
    const html = buildLotReport({ ...base, score: null, epa: [] });
    expect(html).toContain("No score");
    expect(html).toContain("No EPA records found within 400 m.");
  });
});
