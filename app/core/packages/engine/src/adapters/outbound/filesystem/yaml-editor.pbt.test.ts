import { rm } from "node:fs/promises";
import fc from "fast-check";
import { afterEach, describe, expect, test } from "vitest";
import { parse } from "yaml";
import { editYamlDocument } from "./yaml-editor.js";

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("REQ-CFG-02/04 yaml-editor", () => {
  test("property: parse(before) and parse(after) differ only at the target path", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("dark", "light"),
        fc.boolean(),
        fc.constantFrom("dark", "light"),
        (initialTheme, telemetryEnabled, nextTheme) => {
          const before = `cli:\n  theme: ${initialTheme}\n  telemetry:\n    enabled: ${telemetryEnabled}\naddons:\n  skills:\n    dir: ./skills\n`;
          const after = editYamlDocument(before, ["cli", "theme"], nextTheme)._unsafeUnwrap();
          const parsedBefore = parse(before) as Record<string, unknown>;
          const parsedAfter = parse(after) as Record<string, unknown>;
          expect(parsedAfter["addons"]).toEqual(parsedBefore["addons"]);
          const cliBefore = parsedBefore["cli"] as Record<string, unknown>;
          const cliAfter = parsedAfter["cli"] as Record<string, unknown>;
          expect(cliAfter["telemetry"]).toEqual(cliBefore["telemetry"]);
          expect(cliAfter["theme"]).toBe(nextTheme);
        },
      ),
    );
  });
});
