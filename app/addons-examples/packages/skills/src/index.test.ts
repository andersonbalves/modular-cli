import { createTestContext, runCommand } from "@modular-cli/sdk/testing";
import { describe, expect, test } from "vitest";
import manifest from "./index.js";

const cmd = (path: readonly string[]) =>
  manifest.commands.find(
    (c) => c.path.length === path.length && c.path.every((s, i) => s === path[i]),
  )!;

describe("@modular-cli/addon-skills", () => {
  test("list skill returns table and data", async () => {
    const context = createTestContext({ addonId: "skills" });
    const out = (
      await runCommand(cmd(["list", "skill"]), context, { args: {}, options: {} })
    )._unsafeUnwrap();
    expect(out.blocks?.[0]?.kind).toBe("table");
    expect(Array.isArray(out.data)).toBe(true);
  });

  test("install skill succeeds for known skill and fails for unknown", async () => {
    const context = createTestContext({ addonId: "skills" });
    const okOut = (
      await runCommand(cmd(["install", "skill"]), context, {
        args: { name: "fcis-review" },
        options: {},
      })
    )._unsafeUnwrap();
    expect(okOut.blocks).toEqual([
      { kind: "status", level: "success", text: "Skill fcis-review instalada." },
    ]);

    const errOut = await runCommand(cmd(["install", "skill"]), context, {
      args: { name: "missing" },
      options: {},
    });
    expect(errOut._unsafeUnwrapErr().code).toBe("SKILL_NOT_FOUND");

    const emptyOut = await runCommand(cmd(["install", "skill"]), context, {
      args: {},
      options: {},
    });
    expect(emptyOut._unsafeUnwrapErr().code).toBe("INVALID_SKILL_NAME");

    const tuiMod = await manifest.commands[0].loadTui();
    expect(typeof tuiMod.View).toBe("function");
  });
});
