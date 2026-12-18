import { describe, expect, test } from "vitest";
import { ENV_NAME_PATTERN, isValidEnvName } from "./permissions.js";

describe("REQ-ADDON-08 environment variable names", () => {
  test.each(["HOME", "_X", "A1_B"])("%s is valid", (name) => {
    expect(isValidEnvName(name)).toBe(true);
    expect(ENV_NAME_PATTERN.test(name)).toBe(true);
  });

  test.each(["", "h", "home", "1A", "A-B", 1, undefined])("%o is invalid", (name) => {
    expect(isValidEnvName(name)).toBe(false);
  });
});
