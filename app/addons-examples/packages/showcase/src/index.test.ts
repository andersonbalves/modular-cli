import { validateManifest, type CommandDefinition, type ExecutionEnv } from "@modular-cli/sdk";
import { createTestContext, runCommand } from "@modular-cli/sdk/testing";
import { describe, expect, test } from "vitest";
import manifest from "./index.js";

const cmd = (name: string): CommandDefinition =>
  manifest.commands.find((c) => c.path.join(" ") === `showcase ${name}`)!;

describe("@modular-cli/addon-showcase manifest", () => {
  test("REQ-SHOW-01 has id and prefix showcase and declares no permissions", () => {
    expect(manifest.id).toBe("showcase");
    expect(manifest.commandPrefix).toBe("showcase");
    expect(manifest).not.toHaveProperty("permissions");
    expect(validateManifest(manifest).isOk()).toBe(true);
  });

  test("REQ-SHOW-02 exposes the seven commands", () => {
    expect(manifest.commands.map(({ path }) => path.join(" ")).toSorted()).toEqual(
      [
        "showcase blocks",
        "showcase catalog",
        "showcase demo",
        "showcase errors",
        "showcase gallery",
        "showcase progress",
        "showcase spinner",
      ].toSorted(),
    );
  });

  test("REQ-SHOW-02 gallery is view-only and the others but demo are headless only", () => {
    expect(cmd("gallery").loadHeadless).toBeUndefined();
    expect(typeof cmd("gallery").loadTui).toBe("function");
    for (const name of ["catalog", "blocks", "progress", "spinner", "errors"]) {
      expect(typeof cmd(name).loadHeadless, name).toBe("function");
      expect(cmd(name).loadTui, name).toBeUndefined();
    }
  });

  test("REQ-SHOW-02 the loaders resolve to the handlers and the view", async () => {
    expect(typeof (await cmd("gallery").loadTui!()).View).toBe("function");
    const context = createTestContext({ addonId: "showcase" });
    const out = (
      await runCommand(cmd("catalog"), context, { args: {}, options: {} })
    )._unsafeUnwrap();
    expect(out.blocks?.[0]?.kind).toBe("table");
  });

  test("REQ-SHOW-02 gallery without a terminal fails as TUI_REQUIRED", async () => {
    const context = createTestContext({ addonId: "showcase" });
    const error = (
      await runCommand(cmd("gallery"), context, { args: {}, options: {} })
    )._unsafeUnwrapErr();
    expect(error.category).toBe("VALIDATION");
    expect(error.code).toBe("TUI_REQUIRED");
  });

  test("REQ-SHOW-10 demo takes one required component and has both loaders", async () => {
    const demo = cmd("demo");
    expect(demo.args).toEqual([expect.objectContaining({ name: "component", required: true })]);
    expect(typeof (await demo.loadTui!()).View).toBe("function");
    expect(typeof (await demo.loadHeadless!()).execute).toBe("function");
  });

  test("REQ-SHOW-10 demo opens the TUI only for a catalog component on a terminal", () => {
    const terminal: ExecutionEnv = {
      isTty: true,
      isCi: false,
      jsonOutput: false,
      forceNoTui: false,
      simulateTui: false,
    };
    const mode = (component: string, env: ExecutionEnv = terminal) =>
      cmd("demo").resolveMode?.({ args: { component }, options: {} }, env);
    expect(mode("SelectList")).toBe("tui");
    expect(mode("Nope")).toBe("headless");
    expect(mode("block:table")).toBe("headless");
    expect(mode("SelectList", { ...terminal, isCi: true })).toBe("headless");
    expect(mode("SelectList", { ...terminal, jsonOutput: true })).toBe("headless");
  });

  test("REQ-SHOW-07 the options carry their types", () => {
    const types = (name: string) =>
      Object.fromEntries((cmd(name).options ?? []).map(({ name: n, type }) => [n, type]));
    expect(types("blocks")).toEqual({ kind: "string" });
    expect(types("progress")).toEqual({ steps: "number", delay: "number", fail: "boolean" });
    expect(types("spinner")).toEqual({ delay: "number", fail: "boolean" });
    expect(types("errors")).toEqual({ category: "string" });
  });
});
