import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { narrationScript, type NarrationInput } from "./narration";
import { DISCLAIMER } from "./disclaimer";
import { HAZARD_CATEGORIES, HAZARD_LABELS } from "./hazard";
import { EPA_PROGRAMS } from "./epa";

const input = (): fc.Arbitrary<NarrationInput> =>
  fc.record({
    editions: fc
      .uniqueArray(fc.integer({ min: 1867, max: 1930 }), { maxLength: 4 })
      .map((y) => y.sort((a, b) => a - b)),
    aiConfigured: fc.boolean(),
    sheetsRead: fc.nat({ max: 3 }),
    sheetsFailed: fc.nat({ max: 3 }),
    epaPartial: fc.boolean(),
    uses: fc.array(
      fc.record({
        label: fc.string({ minLength: 1, maxLength: 16 }),
        year: fc.integer({ min: 1867, max: 1930 }),
        category: fc.constantFrom(...HAZARD_CATEGORIES),
        distanceMeters: fc.double({ min: 0, max: 400, noNaN: true }),
        confidence: fc.double({ min: 0, max: 1, noNaN: true }),
        uncertain: fc.boolean(),
      }),
      { maxLength: 10 },
    ),
    epa: fc.option(
      fc.array(
        fc.record({
          program: fc.constantFrom(...EPA_PROGRAMS),
          distanceMeters: fc.double({ min: 0, max: 250, noNaN: true }),
          locationApproximate: fc.boolean(),
        }),
        { maxLength: 8 },
      ),
      { nil: null },
    ),
    score: fc.option(
      fc.record({
        score: fc.integer({ min: 0, max: 100 }),
        level: fc.constantFrom("calm", "uneasy", "haunted", "cursed" as const),
      }),
      { nil: null },
    ),
  });

describe("narrationScript", () => {
  it("property: only narrates facts that exist in the evidence", () => {
    fc.assert(
      fc.property(input(), (inp) => {
        const lines = narrationScript(inp);
        for (const l of lines) {
          for (const ref of l.refs) {
            if (ref.kind === "use") {
              const u = inp.uses[ref.index];
              expect(u).toBeDefined();
              // A use is narrated only when it is a confident hazard reading.
              expect(u.uncertain || u.confidence < 0.6).toBe(false);
              expect(u.category).not.toBe("none");
              expect(l.text).toContain(u.label);
              expect(l.text).toContain(String(u.year));
              expect(l.text.toLowerCase()).toContain(
                HAZARD_LABELS[u.category].toLowerCase(),
              );
            }
            if (ref.kind === "edition") expect(inp.editions).toContain(ref.year);
            if (ref.kind === "epa") expect(inp.epa?.[ref.index]).toBeDefined();
            if (ref.kind === "score") expect(inp.score).not.toBeNull();
          }
          // Every year mentioned is an edition year or a narrated use's year. Quoted labels
          // are printed evidence (a real 1921 label reads "BR. ARCHED CEIL'GS 1895").
          let unquoted = l.text;
          for (const r of l.refs)
            if (r.kind === "use")
              unquoted = unquoted.replace(`"${inp.uses[r.index].label}"`, "");
          for (const y of unquoted.match(/\b1[89]\d\d\b/g) ?? []) {
            const ok =
              inp.editions.includes(Number(y)) ||
              l.refs.some(
                (r) => r.kind === "use" && inp.uses[r.index].year === Number(y),
              );
            expect(ok).toBe(true);
          }
        }
      }),
    );
  });

  it("property: hazard lines explain as possibility; the last line is the disclaimer", () => {
    fc.assert(
      fc.property(input(), (inp) => {
        const lines = narrationScript(inp);
        for (const l of lines)
          if (l.refs.some((r) => r.kind === "use")) {
            const why = l.text.split(". ").slice(1).join(". ");
            if (why) expect(why).toMatch(/\b(can|may|could|used|handled)\b/);
          }
        expect(lines.at(-1)!.text.endsWith(DISCLAIMER)).toBe(true);
      }),
    );
  });

  it("property: no false all-clear when evidence is missing", () => {
    fc.assert(
      fc.property(input(), (inp) => {
        const text = narrationScript(inp)
          .map((l) => l.text)
          .join(" ");
        if (inp.aiConfigured && inp.sheetsRead === 0)
          expect(text).not.toMatch(/show no listed/);
        if (inp.epa === null || inp.epaPartial)
          expect(text).not.toMatch(/EPA lists no records/);
      }),
    );
  });

  it("property: never states contamination as fact", () => {
    fc.assert(
      fc.property(input(), (inp) => {
        for (const l of narrationScript(inp)) {
          expect(l.text).not.toMatch(
            /\b(is|are) contaminated\b|\bcontamination (is|was) (found|present)\b/i,
          );
        }
      }),
    );
  });

  it("says plainly when there is no map reading, and invents nothing", () => {
    const lines = narrationScript({
      editions: [1891, 1921],
      aiConfigured: false,
      sheetsRead: 0,
      sheetsFailed: 0,
      epaPartial: false,
      uses: [],
      epa: [],
      score: null,
    });
    const text = lines.map((l) => l.text).join(" ");
    expect(text).toContain("1891");
    expect(text).toContain("1921");
    expect(text).toMatch(/not set up/);
    expect(lines.every((l) => l.refs.every((r) => r.kind !== "use"))).toBe(true);
  });
});
