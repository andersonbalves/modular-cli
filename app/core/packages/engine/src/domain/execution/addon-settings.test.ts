import { describe, expect, test } from "vitest";
import {
  mergeAddonSettings,
  redactSecrets,
  secretKeysOf,
  secretValuesOf,
} from "./addon-settings.js";

describe("REQ-EXEC-02 addon settings", () => {
  test("secretKeysOf lists the fields declared secret", () => {
    expect(
      secretKeysOf({
        configFields: [
          { key: "token", description: "t", type: "string", secret: true },
          { key: "limit", description: "l", type: "number" },
          { key: "other", description: "o", type: "string", secret: false },
        ],
      }),
    ).toEqual(["token"]);
  });

  test("merges the own section with its secrets", () => {
    expect(mergeAddonSettings({ limit: 3 }, { token: "abc" }, ["token"])).toEqual({
      limit: 3,
      token: "abc",
    });
  });

  test("a secret key written in the YAML is ignored", () => {
    expect(mergeAddonSettings({ token: "from-yaml", limit: 1 }, {}, ["token"])).toEqual({
      limit: 1,
    });
  });

  test("secrets that the manifest does not declare are not exposed", () => {
    expect(mergeAddonSettings(undefined, { stray: "x" }, [])).toEqual({});
  });

  test("redactSecrets masks values, longest first, and ignores very short ones", () => {
    expect(redactSecrets("token=abcdef and abc", ["abc", "abcdef"])).toBe(
      "token=[segredo] and [segredo]",
    );
    expect(redactSecrets("a b", ["a"])).toBe("a b");
    expect(redactSecrets("nothing", [])).toBe("nothing");
  });

  test("secretValuesOf gives the strings of the declared secrets present", () => {
    expect(secretValuesOf({ token: "t0k", n: 12345 }, ["token", "n", "missing"])).toEqual([
      "t0k",
      "12345",
    ]);
    expect(secretValuesOf(undefined, ["token"])).toEqual([]);
  });
});
