import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { isValidAddress, normalizeAddress } from "./address";

describe("normalizeAddress", () => {
  it("trims, collapses whitespace, uppercases and drops trailing punctuation", () => {
    expect(normalizeAddress("  90 w  broad st, columbus, oh. ")).toBe(
      "90 W BROAD ST, COLUMBUS, OH",
    );
  });

  it("property: is idempotent", () => {
    fc.assert(
      fc.property(fc.string(), (a) => {
        expect(normalizeAddress(normalizeAddress(a))).toBe(normalizeAddress(a));
      }),
    );
  });

  it("property: output has no leading, trailing or doubled whitespace", () => {
    fc.assert(
      fc.property(fc.string(), (a) => {
        const n = normalizeAddress(a);
        expect(n).toBe(n.trim());
        expect(n).not.toMatch(/\s{2}/);
      }),
    );
  });

  it("rejects empty and over-long input", () => {
    expect(isValidAddress("   ")).toBe(false);
    expect(isValidAddress("x".repeat(201))).toBe(false);
    expect(isValidAddress("90 W Broad St, Columbus, OH")).toBe(true);
  });
});
