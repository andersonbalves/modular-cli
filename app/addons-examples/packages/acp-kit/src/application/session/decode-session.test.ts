import { describe, expect, test } from "vitest";
import { decodeConfigOptions, decodeModes } from "./decode-session.js";

describe("decodeModes", () => {
  test("reads the available modes and the current one", () => {
    expect(
      decodeModes({ availableModes: [{ id: "a", name: "A" }, { id: 1 }], currentModeId: "a" }),
    ).toEqual({ modes: [{ id: "a", name: "A" }], currentModeId: "a" });
  });

  test("anything else is undefined", () => {
    expect(decodeModes(undefined)).toBeUndefined();
    expect(decodeModes({ availableModes: "x" })).toBeUndefined();
  });
});

describe("decodeConfigOptions", () => {
  test("a non-array is undefined", () => {
    expect(decodeConfigOptions(null)).toBeUndefined();
  });

  test("an empty list decodes to an empty list", () => {
    expect(decodeConfigOptions([])).toEqual([]);
  });
});
