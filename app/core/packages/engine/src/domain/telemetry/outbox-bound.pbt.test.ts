import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { planOutboxWrite, type OutboxFile } from "./outbox-bound.js";

const file = (name: string, size: number): OutboxFile => ({ name, size });

describe("REQ-TEL-02 planOutboxWrite", () => {
  test("the total after the plan never exceeds the limit and the newest files survive (property)", () => {
    const files = fc
      .array(fc.integer({ min: 1, max: 50 }), { maxLength: 20 })
      .map((sizes) => sizes.map((size, index) => file(`${String(index).padStart(4, "0")}`, size)));
    fc.assert(
      fc.property(
        files,
        fc.integer({ min: 1, max: 60 }),
        fc.integer({ min: 1, max: 200 }),
        (existing, size, limit) => {
          const plan = planOutboxWrite(existing, size, limit);
          const kept = existing.filter((item) => !plan.remove.includes(item.name));
          const total = kept.reduce((sum, item) => sum + item.size, 0) + (plan.write ? size : 0);
          expect(total).toBeLessThanOrEqual(limit);
          const removedIndexes = plan.remove.map((name) => Number(name));
          const maxRemoved = Math.max(-1, ...removedIndexes);
          expect(kept.every((item) => Number(item.name) > maxRemoved)).toBe(true);
        },
      ),
    );
  });
});
