import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { jpegSize } from "./jpeg";

const fixture = path.join(
  __dirname,
  "../extract/golden/columbus-1921-p21-high-broad.jpg",
);

describe("jpegSize", () => {
  it.skipIf(!existsSync(fixture))("reads the size of a real LoC IIIF crop", () => {
    expect(jpegSize(new Uint8Array(readFileSync(fixture)))).toEqual([800, 800]);
  });

  it("property: never throws on arbitrary bytes", () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 300 }), (b) => {
        const r = jpegSize(b);
        if (r) expect(r[0] > 0 && r[1] > 0).toBe(true);
      }),
    );
  });

  it("returns null for non-JPEG data", () => {
    expect(jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
  });
});
