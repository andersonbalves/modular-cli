import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, test } from "vitest";
import { parse } from "yaml";
import { editYamlDocument, writeYamlSetting } from "./yaml-editor.js";

const directories: string[] = [];
const makeTempDir = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), "addon-yaml-"));
  directories.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("REQ-CFG-02/04 yaml-editor", () => {
  test("preserves comments, key ordering and unrelated sections when updating a path", () => {
    const before = [
      "# Top comment",
      "cli:",
      "  # Theme preference",
      "  theme: dark",
      "  telemetry:",
      "    enabled: true",
      "# Addon config",
      "addons:",
      "  devin:",
      "    baseUrl: https://api.devin.ai",
      "",
    ].join("\n");

    const updated = editYamlDocument(before, ["cli", "theme"], "light")._unsafeUnwrap();
    expect(updated).toContain("# Top comment");
    expect(updated).toContain("# Theme preference");
    expect(updated).toContain("# Addon config");
    expect(updated.indexOf("cli:")).toBeLessThan(updated.indexOf("addons:"));
    expect(parse(updated)).toEqual({
      cli: { theme: "light", telemetry: { enabled: true } },
      addons: { devin: { baseUrl: "https://api.devin.ai" } },
    });
  });

  test("creates a new YAML document when the file is absent or empty", () => {
    const created = editYamlDocument(undefined, ["cli", "theme"], "light")._unsafeUnwrap();
    expect(parse(created)).toEqual({ cli: { theme: "light" } });
  });

  test("refuses syntax errors, anchors/aliases and multi-document YAML with CONFIG_FILE_INVALID", () => {
    const invalidSyntax = "cli:\n  theme: [unclosed\n";
    const syntaxErr = editYamlDocument(invalidSyntax, ["cli", "theme"], "light")._unsafeUnwrapErr();
    expect(syntaxErr.code).toBe("CONFIG_FILE_INVALID");
    expect(syntaxErr.message).toMatch(/linha \d+/);

    const withAnchor = "defaults: &def\n  theme: dark\ncli:\n  <<: *def\n";
    const anchorErr = editYamlDocument(withAnchor, ["cli", "theme"], "light")._unsafeUnwrapErr();
    expect(anchorErr.code).toBe("CONFIG_FILE_INVALID");

    const multiDoc = "---\ncli:\n  theme: dark\n---\ncli:\n  theme: light\n";
    const multiErr = editYamlDocument(multiDoc, ["cli", "theme"], "light")._unsafeUnwrapErr();
    expect(multiErr.code).toBe("CONFIG_FILE_INVALID");
  });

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

  test("writeYamlSetting writes atomically and leaves invalid file untouched", async () => {
    const dir = await makeTempDir();
    const configPath = join(dir, "config.yaml");
    await writeFile(configPath, "# keep me\ncli:\n  theme: dark\n", "utf8");

    const okRes = await writeYamlSetting(configPath, ["cli", "theme"], "light");
    expect(okRes.isOk()).toBe(true);
    const saved = await readFile(configPath, "utf8");
    expect(saved).toContain("# keep me");
    expect(saved).toContain("theme: light");

    const broken = "cli:\n  theme: [broken\n";
    await writeFile(configPath, broken, "utf8");
    const errRes = await writeYamlSetting(configPath, ["cli", "theme"], "dark");
    expect(errRes._unsafeUnwrapErr().code).toBe("CONFIG_FILE_INVALID");
    expect(await readFile(configPath, "utf8")).toBe(broken);
  });
});
