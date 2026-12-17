import { runInNewContext } from "node:vm";
import { describe, expect, test } from "vitest";
import { sameJson } from "./json-equality.js";

describe("REQ-TKIT JSON equality", () => {
  test.each([
    [1, 1],
    [null, null],
    [
      [1, [2]],
      [1, [2]],
    ],
    [{ a: { b: 1 } }, { a: { b: 1 } }],
    [Object.create(null) as object, {}],
    [runInNewContext("({ a: 1 })") as object, { a: 1 }],
  ])("%o says the same as %o", (logical, parsed) => {
    expect(sameJson(logical, parsed)).toBe(true);
  });

  test.each([
    [1, "1"],
    [{}, null],
    [[1], [1, 2]],
    [[1], { 0: 1 }],
    [{ a: 1 }, [1]],
    [{ a: undefined }, {}],
    [{ a: 1 }, { b: 1 }],
    [new Date(0), {}],
    [new Map(), {}],
  ])("%o differs from %o", (logical, parsed) => {
    expect(sameJson(logical, parsed)).toBe(false);
  });
});
