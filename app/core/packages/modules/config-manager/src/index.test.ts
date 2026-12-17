import type { ModeResolver } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import manifest from "./index.js";

const interactive = {
  isTty: true,
  isCi: false,
  jsonOutput: false,
  forceNoTui: false,
  simulateTui: false,
};

const commands: readonly {
  readonly path: readonly string[];
  readonly loadHeadless: () => Promise<{ readonly execute: unknown }>;
  readonly loadTui?: () => Promise<{ readonly View: unknown }>;
  readonly resolveMode?: ModeResolver;
}[] = manifest.commands;

describe("config-manager manifest", () => {
  test("declares the configuration commands, each with its loaders", async () => {
    expect(commands.map((command) => command.path.join(" "))).toEqual([
      "config show",
      "config get",
      "config set",
      "config addon",
      "config reset",
    ]);
    for (const command of commands) {
      expect((await command.loadHeadless()).execute).toBeTypeOf("function");
      if (command.loadTui !== undefined) {
        expect((await command.loadTui()).View).toBeTypeOf("function");
      }
    }
  });

  test("REQ-CFG-05 reset asks interactively unless --yes was given", () => {
    const reset = commands.find((command) => command.path.join(" ") === "config reset");
    const mode = (options: Record<string, boolean>) =>
      reset?.resolveMode?.({ args: {}, options }, interactive);
    expect(mode({ yes: true })).toBe("headless");
    expect(mode({})).toBe("tui");
  });
});
