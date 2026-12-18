import {
  validateManifest,
  type CommandDefinition,
  type CommandInput,
  type ExecutionEnv,
} from "@modular-cli/sdk";
import { createTestContext, runCommand } from "@modular-cli/sdk/testing";
import { describe, expect, test } from "vitest";
import manifest from "./index.js";

const command = (name: string): CommandDefinition =>
  manifest.commands.find((c) => c.path.join(" ") === name)!;
const run = (name: string, args: CommandInput["args"]) =>
  runCommand(command(name), createTestContext({ addonId: "hello" }), { args, options: {} });

const terminal: ExecutionEnv = {
  isTty: true,
  isCi: false,
  jsonOutput: false,
  forceNoTui: false,
  simulateTui: false,
};

describe("@modular-cli/addon-hello", () => {
  test("REQ-HELLO-01 the manifest is valid", () => {
    expect(validateManifest(manifest).isOk()).toBe(true);
  });

  test("REQ-HELLO-01 hello say greets the given name, or the world", async () => {
    expect((await run("hello say", { name: "Ana" }))._unsafeUnwrap()).toEqual({
      data: { name: "Ana", greeting: "Olá, Ana!" },
      blocks: [{ kind: "status", level: "success", text: "Olá, Ana!" }],
    });
    expect((await run("hello say", {}))._unsafeUnwrap().blocks).toEqual([
      { kind: "status", level: "success", text: "Olá, mundo!" },
    ]);
  });

  test("REQ-HELLO-02 hello say rejects a blank name", async () => {
    expect((await run("hello say", { name: " " }))._unsafeUnwrapErr().code).toBe("INVALID_NAME");
  });

  test("REQ-HELLO-03 hello ask works headless with a name", async () => {
    expect((await run("hello ask", { name: "Ana" }))._unsafeUnwrap().blocks).toEqual([
      { kind: "status", level: "success", text: "Olá, Ana!" },
    ]);
  });

  test("REQ-HELLO-04 hello ask without a name fails headless", async () => {
    expect((await run("hello ask", {}))._unsafeUnwrapErr()).toMatchObject({
      category: "VALIDATION",
      code: "NAME_REQUIRED",
    });
  });

  test("REQ-HELLO-05 hello ask opens the TUI only without a name on a terminal", async () => {
    const ask = command("hello ask");
    const mode = (args: CommandInput["args"], env: ExecutionEnv) =>
      ask.resolveMode?.({ args, options: {} }, env);
    expect(mode({}, terminal)).toBe("tui");
    expect(mode({ name: "Ana" }, terminal)).toBe("headless");
    expect(mode({}, { ...terminal, jsonOutput: true })).toBe("headless");
    expect(typeof (await ask.loadTui?.())?.View).toBe("function");
  });
});
