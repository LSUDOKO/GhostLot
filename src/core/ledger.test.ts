import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  MAX_ATTEMPTS,
  nextItem,
  transition,
  type Ledger,
  type LedgerStatus,
} from "./ledger";

const KINDS = ["city_index", "read_sheets", "epa_recheck"] as const;
const STATUSES: LedgerStatus[] = ["queued", "running", "done", "failed"];

const ledger = (): fc.Arbitrary<Ledger> =>
  fc
    .uniqueArray(
      fc.record({
        id: fc.string({ minLength: 1, maxLength: 6 }),
        kind: fc.constantFrom(...KINDS),
        target: fc.string({ maxLength: 10 }),
        status: fc.constantFrom(...STATUSES),
        attempts: fc.integer({ min: 0, max: MAX_ATTEMPTS }),
        createdAt: fc
          .integer({ min: 0, max: 1e6 })
          .map((n) => new Date(n * 1000).toISOString()),
        updatedAt: fc.constant("1970-01-01T00:00:00.000Z"),
        note: fc.constant(""),
      }),
      { selector: (i) => i.id, maxLength: 12 },
    )
    .map((items) => ({ version: 1 as const, items }));

const ops = () =>
  fc.array(
    fc.record({
      pickKind: fc.option(fc.constantFrom(...KINDS), { nil: undefined }),
      outcome: fc.constantFrom("done", "failed" as const),
    }),
    { maxLength: 30 },
  );

describe("work ledger", () => {
  it("property: nextItem never returns done, running, or exhausted items; oldest first", () => {
    fc.assert(
      fc.property(
        ledger(),
        fc.option(fc.constantFrom(...KINDS), { nil: undefined }),
        (l, kind) => {
          const n = nextItem(l, kind);
          const eligible = l.items.filter(
            (i) =>
              (kind === undefined || i.kind === kind) &&
              (i.status === "queued" || i.status === "failed") &&
              i.attempts < MAX_ATTEMPTS,
          );
          if (eligible.length === 0) {
            expect(n).toBeNull();
            return;
          }
          expect(n).not.toBeNull();
          expect(eligible.map((i) => i.id)).toContain(n!.id);
          for (const e of eligible) expect(n!.createdAt <= e.createdAt).toBe(true);
        },
      ),
    );
  });

  it("property: a conductor run never does an item twice once done, and never exceeds the attempt cap", () => {
    fc.assert(
      fc.property(ledger(), ops(), (start, steps) => {
        let l = start;
        const doneBefore = new Set(
          l.items.filter((i) => i.status === "done").map((i) => i.id),
        );
        const t = (k: number) => new Date(2e12 + k * 1000).toISOString();
        steps.forEach((s, k) => {
          const item = nextItem(l, s.pickKind);
          if (!item) return;
          expect(doneBefore.has(item.id)).toBe(false);
          l = transition(l, item.id, "running", t(k));
          l = transition(
            l,
            item.id,
            s.outcome,
            t(k),
            s.outcome === "failed" ? "test failure" : "",
          );
          if (s.outcome === "done") doneBefore.add(item.id);
        });
        for (const i of l.items) expect(i.attempts).toBeLessThanOrEqual(MAX_ATTEMPTS);
        expect(l.items.map((i) => i.id).sort()).toEqual(
          start.items.map((i) => i.id).sort(),
        );
      }),
    );
  });

  it("rejects invalid transitions", () => {
    const l: Ledger = {
      version: 1,
      items: [
        {
          id: "a",
          kind: "epa_recheck",
          target: "x",
          status: "done",
          attempts: 1,
          createdAt: "1",
          updatedAt: "1",
          note: "",
        },
      ],
    };
    expect(() => transition(l, "a", "running", "2")).toThrow();
    expect(() => transition(l, "missing", "running", "2")).toThrow();
  });
});
