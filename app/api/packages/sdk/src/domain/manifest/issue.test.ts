import { describe, expect, test } from "vitest";
import { isNonEmptyString, isRecord, issue } from "./issue.js";

describe("manifest validation issues", () => {
  test("an issue carries its text", () => {
    expect(issue("x")).toEqual({ text: "x" });
  });

  test("only plain objects are records", () => {
    expect(isRecord({})).toBe(true);
    for (const value of [null, [], "a", 1, undefined]) expect(isRecord(value)).toBe(false);
  });

  test("blank strings are empty", () => {
    expect(isNonEmptyString("a")).toBe(true);
    for (const value of ["", "  ", 1, undefined]) expect(isNonEmptyString(value)).toBe(false);
  });
});
