import { describe, expect, test } from "vitest";
import { engineErrors } from "./engine-errors.js";

describe("REQ-ERR engine errors", () => {
  test.each([
    [engineErrors.invalidPolicy(["a", "b"]), "INTERNAL", "INVALID_POLICY", { issues: "a; b" }],
    [engineErrors.cliHomeUnavailable("/h"), "INTERNAL", "CLI_HOME_UNAVAILABLE", { path: "/h" }],
    [engineErrors.addonLoadFailed("p"), "INTERNAL", "ADDON_LOAD_FAILED", { package: "p" }],
    [
      engineErrors.invalidAddonSettings("a", ["x"]),
      "VALIDATION",
      "INVALID_ADDON_SETTINGS",
      { addon: "a" },
    ],
    [engineErrors.invalidUsage("m"), "VALIDATION", "INVALID_USAGE", undefined],
    [engineErrors.hostFailure(), "INTERNAL", "UNEXPECTED_FAILURE", undefined],
  ])("%s/%s", (error, category, code, details) => {
    expect(error).toMatchObject({ category, code });
    expect(error.hint).toBeTruthy();
    expect(error.details).toEqual(details);
  });
});
