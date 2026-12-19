import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { selectAcceptedDecisions } from "./decisions";

const statuses = ["accepted", "accepted (amended)", "proposed", "superseded by 0099"] as const;

const decisionSet = fc
  .uniqueArray(fc.integer({ min: 1, max: 99 }), { minLength: 0, maxLength: 12 })
  .chain((numbers) =>
    fc.tuple(...numbers.map((n) => fc.constantFrom(...statuses).map((status) => ({ n, status })))),
  );

const file = ({ n, status }: { n: number; status: string }) => ({
  name: `${String(n).padStart(4, "0")}-decision.md`,
  text: `# Decision ${n}\n\n- Status: ${status}\n\nBody.\n`,
});

describe("selectAcceptedDecisions properties", () => {
  it("yields exactly the accepted decisions, sorted, with unique routes", () => {
    fc.assert(
      fc.property(decisionSet, (items) => {
        const decisions = selectAcceptedDecisions(items.map(file), {})._unsafeUnwrap();
        const expected = items
          .filter((item) => item.status.startsWith("accepted"))
          .map((item) => file(item).name)
          .sort();
        expect(decisions.map((d) => d.filename)).toEqual(expected);
        expect(new Set(decisions.map((d) => d.slug)).size).toBe(decisions.length);
      }),
    );
  });

  it("does not depend on the order of the input files", () => {
    fc.assert(
      fc.property(decisionSet, fc.integer(), (items, seed) => {
        const files = items.map(file);
        const shuffled = [...files].sort(
          (a, b) => ((a.name.length * seed) % 7) - ((b.name.length * seed) % 7),
        );
        expect(selectAcceptedDecisions(shuffled, {})._unsafeUnwrap()).toEqual(
          selectAcceptedDecisions(files, {})._unsafeUnwrap(),
        );
      }),
    );
  });
});
