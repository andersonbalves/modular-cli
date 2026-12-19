import { describe, expect, test } from "vitest";
import { ENV_NAME_PATTERN, isValidEnvName, isValidExecutableName } from "./permissions.js";

describe("REQ-ADDON-08 environment variable names", () => {
  test.each(["HOME", "_X", "A1_B"])("%s is valid", (name) => {
    expect(isValidEnvName(name)).toBe(true);
    expect(ENV_NAME_PATTERN.test(name)).toBe(true);
  });

  test.each(["", "h", "home", "1A", "A-B", 1, undefined])("%o is invalid", (name) => {
    expect(isValidEnvName(name)).toBe(false);
  });
});

describe("REQ-ADDON-08 executable names", () => {
  test.each(["devin", "node", "git-lfs", "python3.12", "a_b"])("%s is valid", (name) => {
    expect(isValidExecutableName(name)).toBe(true);
  });

  test.each(["", "/usr/bin/devin", "../devin", "..", ".hidden", "*", "a/b", "a b", 1, undefined])(
    "%o is invalid",
    (name) => {
      expect(isValidExecutableName(name)).toBe(false);
    },
  );
});
