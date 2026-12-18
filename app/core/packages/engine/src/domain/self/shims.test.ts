import { describe, expect, test } from "vitest";
import { renderPosixShim, renderWindowsShim } from "./shims.js";

describe("REQ-INSTL shim rendering", () => {
  test("quotes the home for the POSIX shell", () => {
    const shim = renderPosixShim("/home/o'brien");
    expect(shim.startsWith("#!/bin/sh\n")).toBe(true);
    expect(shim).toContain(`HOME_DIR='/home/o'\\''brien'\n`);
    expect(shim).toContain("version-guard.cjs");
    expect(shim).toContain('[ "$ATTEMPT" -lt 5 ]');
  });

  test("escapes percent signs and uses CRLF on Windows", () => {
    const shim = renderWindowsShim("C:\\100%");
    expect(shim).toContain('set "HOME_DIR=C:\\100%%"\r\n');
    expect(shim).toContain("DisableDelayedExpansion");
    expect(shim.split("\r\n").join("")).not.toContain("\n");
  });
});
