import { describe, expect, test } from "vitest";
import { authorizeSpawn } from "./authorize-spawn.js";

describe("REQ-PORT-11 authorizeSpawn", () => {
  test("a granted name is allowed", () => {
    expect(authorizeSpawn(["devin"], "devin")).toEqual({ ok: true });
  });

  test("a name that is not granted is refused", () => {
    expect(authorizeSpawn(["devin"], "bash")).toEqual({ ok: false, reason: "not_granted" });
    expect(authorizeSpawn([], "devin")).toEqual({ ok: false, reason: "not_granted" });
  });

  test("a name that is not a plain executable name is refused even when listed", () => {
    expect(authorizeSpawn(["../sh"], "../sh")).toEqual({ ok: false, reason: "not_granted" });
  });

  test("an explicit path must have the granted file name", () => {
    expect(authorizeSpawn(["devin"], "devin", "/opt/x/devin")).toEqual({ ok: true });
    expect(authorizeSpawn(["devin"], "devin", "/opt/x/bash")).toEqual({
      ok: false,
      reason: "path_mismatch",
    });
  });

  test("a Windows path and extension are understood", () => {
    expect(authorizeSpawn(["devin"], "devin", "C:\\tools\\devin.EXE")).toEqual({ ok: true });
    expect(authorizeSpawn(["devin"], "devin", "C:\\tools\\other.exe")).toMatchObject({ ok: false });
  });
});
