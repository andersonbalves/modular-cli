import { describe, expect, test } from "vitest";
import { parseDevAddonDirectories } from "./dev-directories.js";

describe("REQ-WATCH-02 development directories", () => {
  test("splits on commas, trims, resolves against cwd and drops duplicates and blanks", () => {
    expect(parseDevAddonDirectories(" a, /abs/b ,,a", "/work")).toEqual(["/work/a", "/abs/b"]);
  });

  test("an unset variable means no directories", () => {
    expect(parseDevAddonDirectories(undefined, "/work")).toEqual([]);
  });
});
