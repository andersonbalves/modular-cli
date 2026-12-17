import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test } from "vitest";
import { cliError, isCliError } from "../src/domain/errors/cli-error.js";

const distRoot = join(import.meta.dirname, "..", "dist");

describe("REQ-ERR-01 recognized across copies", () => {
  test("a value created by another copy of the SDK is recognized", async () => {
    const copy = mkdtempSync(join(tmpdir(), "sdk-copy-"));
    cpSync(join(distRoot, "domain", "errors"), join(copy, "errors"), { recursive: true });
    const other = (await import(
      /* @vite-ignore */ pathToFileURL(join(copy, "errors", "cli-error.js")).href
    )) as typeof import("../src/domain/errors/cli-error.js");
    const foreign = other.cliError.auth("NO_SESSION", "x");
    expect(other.isCliError).not.toBe(isCliError);
    expect(isCliError(foreign)).toBe(true);
    expect(other.isCliError(cliError.auth("NO_SESSION", "x"))).toBe(true);
  });
});
