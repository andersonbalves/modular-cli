import { describe, expect, test } from "vitest";
import type { CommandDefinition } from "../domain/manifest/command-definition.js";
import { instrumentLoaders } from "./instrument-loaders.js";

const loadHeadless = () => Promise.resolve({ execute: () => undefined as never });
const eagerTui = () => ({ View: () => null }) as never;
const make = (): CommandDefinition => ({
  path: ["a", "b"],
  summary: "s",
  loadHeadless,
  loadTui: eagerTui,
});

describe("REQ-TKIT loader instrumentation", () => {
  test("records each call and whether it was deferred, then restores", () => {
    const command = make();
    const { calls, restore } = instrumentLoaders([command]);
    void command.loadHeadless?.();
    void command.loadTui?.();
    expect(calls).toEqual([
      { command: "a b", loader: "loadHeadless", deferred: true },
      { command: "a b", loader: "loadTui", deferred: false },
    ]);
    restore();
    expect(command.loadHeadless).toBe(loadHeadless);
    expect(command.loadTui).toBe(eagerTui);
  });

  test("leaves frozen commands and absent loaders alone", () => {
    const frozen = Object.freeze(make());
    const bare: CommandDefinition = { path: ["c"], summary: "s", loadHeadless };
    instrumentLoaders([frozen, bare]);
    expect(frozen.loadHeadless).toBe(loadHeadless);
    expect(bare.loadTui).toBeUndefined();
    expect(bare.loadHeadless).not.toBe(loadHeadless);
  });
});
