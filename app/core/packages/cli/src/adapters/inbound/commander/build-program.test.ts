import type { CommandNode } from "@modular-cli/engine";
import { describe, expect, test, vi } from "vitest";
import {
  buildProgram,
  groupHelp,
  groupInvocation,
  parseProgram,
  type ProgramConfig,
} from "./build-program.js";

const leaf = {
  segment: "add",
  children: [],
  command: {
    source: { addonId: "demo", trustTier: "builtin" },
    data: {
      summary: "Adds",
      description: "Longer",
      examples: ["demo add x"],
      args: [
        { name: "name", required: true },
        { name: "rest", variadic: true },
      ],
      options: [
        { name: "count", short: "c", type: "number" },
        { name: "force", type: "boolean" },
      ],
    },
  },
};
const tree = [{ segment: "demo", children: [leaf] }] as unknown as readonly CommandNode[];
const setup = (): ProgramConfig & { out: ReturnType<typeof vi.fn> } => {
  const out = vi.fn();
  return { version: "1.2.3", tree, write: { out, err: vi.fn() }, out };
};

describe("REQ-CMD command program", () => {
  test("parses a command with its arguments and typed options", async () => {
    const parsed = await parseProgram(setup(), [
      "demo",
      "add",
      "a",
      "b",
      "c",
      "-c",
      "2",
      "--force",
    ]);
    expect(parsed).toMatchObject({
      kind: "command",
      path: ["demo", "add"],
      input: { args: { name: "a", rest: ["b", "c"] }, options: { count: 2, force: true } },
    });
  });

  test("turns bad input into a PT-BR usage error", async () => {
    const parsed = await parseProgram(setup(), ["demo", "add", "a", "--count", "x"]);
    expect(parsed).toMatchObject({ kind: "usage-error", message: expect.stringContaining("é") });
    expect(await parseProgram(setup(), ["nope"])).toMatchObject({ kind: "usage-error" });
  });

  test("recognizes a group and leaves handlers alone", async () => {
    expect(groupInvocation(tree, ["demo"])).toEqual(["demo"]);
    expect(groupInvocation(tree, ["demo", "add"])).toBeUndefined();
    expect(groupInvocation(tree, ["x"])).toBeUndefined();
    expect(await parseProgram(setup(), [])).toEqual({ kind: "group", path: [] });
  });

  test("prints version and translated help", async () => {
    const config = setup();
    expect(await parseProgram(config, ["--version"])).toEqual({ kind: "exit", exitCode: 0 });
    await groupHelp(config, ["demo", "add"]);
    const text = config.out.mock.calls.map((call) => call[0]).join("");
    expect(text).toContain("Uso:");
    expect(text).toContain("Origem: demo [builtin]");
    expect(text).toContain("  demo add x");
    expect(buildProgram(config, () => {}).name()).toBe("modular-cli");
  });
});
