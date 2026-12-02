import { describe, expect, it } from "vitest";
import { epaAt } from "./epa";

// Live EPA services (geodata.epa.gov FRS and UST Finder). Network is real.
// Set GHOSTLOT_OFFLINE=1 to skip when there is no network.
describe.skipIf(process.env.GHOSTLOT_OFFLINE === "1")("epaAt (live EPA)", () => {
  it(
    "returns records near High & Broad, Columbus, all within the radius, with sources",
    { timeout: 60_000 },
    async () => {
      const r = await epaAt([-83.0007, 39.9622], 250);
      expect(r.sources).toHaveLength(5);
      expect(r.sources.some((s) => s.status === "ok")).toBe(true);
      for (const x of r.records) {
        expect(x.distanceMeters).toBeLessThanOrEqual(250);
        expect(x.url.startsWith("https://")).toBe(true);
        // No raw resident names such as "UNKNOWN (<SURNAME> RESIDENCE)".
        expect(x.name).not.toMatch(/\(\w+ RESIDENCE\)/i);
      }
      expect(r.ustSnapshotNote).toMatch(/2018-2021/);
    },
  );
});
