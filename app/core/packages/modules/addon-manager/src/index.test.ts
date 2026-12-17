import { describe, expect, test } from "vitest";
import manifest from "./index.js";

const commands: readonly {
  readonly path: readonly string[];
  readonly loadHeadless: () => Promise<{ readonly execute: unknown }>;
  readonly loadTui?: () => Promise<{ readonly View: unknown }>;
}[] = manifest.commands;

const names = commands.map((command) => command.path.join(" "));

describe("addon-manager manifest", () => {
  test("declares every addon management command", () => {
    expect(names).toEqual([
      "addon install",
      "addon update",
      "addon uninstall",
      "addon rollback",
      "addon list",
      "addon enable",
      "addon disable",
      "addon permissions",
      "init addon",
    ]);
  });

  test("loads a headless handler for each command and a view where declared", async () => {
    for (const command of commands) {
      expect((await command.loadHeadless()).execute).toBeTypeOf("function");
      if (command.loadTui !== undefined) {
        expect((await command.loadTui()).View).toBeTypeOf("function");
      }
    }
    expect(commands.filter((c) => c.loadTui !== undefined)).toHaveLength(3);
  });
});
