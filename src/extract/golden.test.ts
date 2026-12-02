import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { isBedrockConfigured, readImage } from "@/lib/bedrock";
import { jpegSize } from "@/lib/jpeg";
import { isHazard } from "@/core/hazard";
import { reconcileCategory } from "@/core/reading";
import { extractionPrompt } from "./prompt";
import { parseModelOutput } from "./schema";
import golden from "./golden/samples.json";

// Golden samples call the real model on real LoC crops. They are skipped
// (not passed) when Bedrock is not configured; see docs/KIRO_LOG.md.
describe.skipIf(!isBedrockConfigured())("golden samples (live Bedrock)", () => {
  for (const s of golden.samples) {
    it(s.file, { timeout: 120_000 }, async () => {
      const jpeg = new Uint8Array(readFileSync(path.join(__dirname, "golden", s.file)));
      const [w, h] = jpegSize(jpeg)!;
      const out = parseModelOutput(await readImage(jpeg, extractionPrompt(w, h)));
      expect(out, "model output must pass the schema").not.toBeNull();
      const items = out!.items.map((i) => ({
        ...i,
        category: reconcileCategory(i.label, i.category),
      }));
      for (const m of s.mustInclude) {
        const hit = items.find((i) =>
          i.label.toUpperCase().includes(m.labelContains.toUpperCase()),
        );
        expect(hit, `expected a label containing ${m.labelContains}`).toBeDefined();
        expect(hit!.category).toBe(m.category);
        if ("material" in m && m.material) expect(hit!.material).toBe(m.material);
      }
      if (s.mustNotIncludeHazards) {
        expect(items.filter((i) => i.confidence >= 0.6 && isHazard(i.category))).toEqual(
          [],
        );
      }
    });
  }
});
