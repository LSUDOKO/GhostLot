import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { readingOutcome, SHEET_STATUSES } from "./readiness";

const statuses = () => fc.array(fc.constantFrom(...SHEET_STATUSES), { maxLength: 8 });

describe("readingOutcome", () => {
  it("property: a score is allowed only when at least one sheet was actually read", () => {
    fc.assert(
      fc.property(fc.boolean(), statuses(), (configured, ss) => {
        const o = readingOutcome(configured, ss);
        const read = ss.filter((s) => s === "read" || s === "cached").length;
        expect(o.canScore).toBe(configured && read > 0);
        expect(o.readSheets).toBe(configured ? read : 0);
        if (o.canScore) expect(o.why).toBeNull();
        else expect(o.why).not.toBeNull();
      }),
    );
  });

  it("property: partial exactly when some sheets were read and some failed", () => {
    fc.assert(
      fc.property(statuses(), (ss) => {
        const o = readingOutcome(true, ss);
        const failed = ss.filter(
          (s) => s === "unavailable" || s === "invalid_output",
        ).length;
        expect(o.failedSheets).toBe(failed);
        expect(o.partial).toBe(o.canScore && failed > 0);
      }),
    );
  });

  it("an outage gives no score, never a calm 0", () => {
    const o = readingOutcome(true, ["unavailable", "invalid_output"]);
    expect(o.canScore).toBe(false);
    expect(o.why).toMatch(/could not be read/);
  });
});
