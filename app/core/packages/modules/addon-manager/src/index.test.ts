import { describe, expect, test } from "vitest";
import * as handlers from "./adapters/inbound/addon-manager.handlers.js";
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

  test.each([
    ["addon install", handlers.installHandler],
    ["addon update", handlers.updateHandler],
    ["addon uninstall", handlers.uninstallHandler],
    ["addon rollback", handlers.rollbackHandler],
    ["addon list", handlers.listHandler],
    ["addon enable", handlers.enableHandler],
    ["addon disable", handlers.disableHandler],
    ["addon permissions", handlers.permissionsHandler],
    ["init addon", handlers.initAddonHandler],
  ])("wires %s to its handler", async (path, handler) => {
    const command = manifest.commands.find((c) => c.path.join(" ") === path);
    expect(await command?.loadHeadless()).toBe(handler);
  });
});
