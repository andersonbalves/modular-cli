import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { outboxFileName, planOutboxWrite, type OutboxFile } from "./outbox-bound.js";

const file = (name: string, size: number): OutboxFile => ({ name, size });

describe("REQ-TEL-02 planOutboxWrite", () => {
  test("keeps everything when the new file fits", () => {
    expect(planOutboxWrite([file("a", 10), file("b", 10)], 5, 100)).toEqual({
      write: true,
      remove: [],
    });
  });

  test("deletes the oldest files first until the new file fits", () => {
    const existing = [file("0003", 40), file("0001", 40), file("0002", 40)];
    expect(planOutboxWrite(existing, 30, 100)).toEqual({ write: true, remove: ["0001", "0002"] });
  });

  test("fits exactly at the limit", () => {
    expect(planOutboxWrite([file("a", 70)], 30, 100)).toEqual({ write: true, remove: [] });
  });

  test("a new file larger than the limit is not written and the outbox is emptied", () => {
    expect(planOutboxWrite([file("a", 10), file("b", 10)], 101, 100)).toEqual({
      write: false,
      remove: ["a", "b"],
    });
  });

  test("an outbox already over the limit is trimmed", () => {
    expect(planOutboxWrite([file("a", 80), file("b", 80)], 10, 100).remove).toEqual(["a"]);
  });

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

describe("outboxFileName", () => {
  test("sorts chronologically as text and carries the pid", () => {
    const early = outboxFileName(9_999_999_999, 42);
    const late = outboxFileName(10_000_000_000, 7);
    expect(early < late).toBe(true);
    expect(early).toBe("0009999999999-42.jsonl");
  });
});
