import { validateManifest, type CommandDefinition } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import manifest from "./index.js";

describe("REQ-DEVIN-01 manifest", () => {
  test("id and prefix devin, and only the devin executable as permission", () => {
    expect(validateManifest(manifest).isOk()).toBe(true);
    expect(manifest.id).toBe("devin");
    expect(manifest.commandPrefix).toBe("devin");
    expect(manifest.permissions).toEqual({ spawn: ["devin"] });
    expect(manifest.configFields?.map((field) => field.key)).toEqual(["binaryPath"]);
  });

  test("REQ-DEVIN-02 a single view-only command with the prompt and the session options", () => {
    expect(manifest.commands).toHaveLength(1);
    const chat: CommandDefinition | undefined = manifest.commands[0];
    expect(chat?.path).toEqual(["devin"]);
    expect(chat?.loadHeadless).toBeUndefined();
    expect(chat?.args).toEqual([expect.objectContaining({ name: "prompt", variadic: true })]);
    expect(chat?.options?.map(({ name, type }) => [name, type])).toEqual([
      ["continue", "boolean"],
      ["resume", "string"],
      ["model", "string"],
    ]);
    expect(chat?.options?.find(({ name }) => name === "resume")?.valueOptional).toBe(true);
  });

  test("REQ-DEVIN-02 the chat view runs full screen", async () => {
    const module = await manifest.commands[0]?.loadTui?.();
    expect(module?.fullScreen).toBe(true);
    expect(typeof module?.View).toBe("function");
  });
});
