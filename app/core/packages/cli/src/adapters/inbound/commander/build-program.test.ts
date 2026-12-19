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
        { name: "resume", type: "string", valueOptional: true },
      ],
    },
  },
};
const tree = [{ segment: "demo", children: [leaf] }] as unknown as readonly CommandNode[];
const setup = (): ProgramConfig & { out: ReturnType<typeof vi.fn> } => {
  const out = vi.fn();
  return { version: "1.2.3", tree, write: { out, err: vi.fn() }, out };
};

const viewOnlyTree = [
  {
    segment: "demo",
    children: [
      {
        segment: "dash",
        children: [],
        command: {
          source: { addonId: "demo", trustTier: "builtin" },
          data: { summary: "Painel", viewOnly: true, args: [], options: [] },
        },
      },
    ],
  },
] as unknown as readonly CommandNode[];

describe("REQ-CMD-03 interactive commands in help", () => {
  test("a view-only command says it needs a terminal", async () => {
    const out = vi.fn();
    const config: ProgramConfig = {
      version: "1",
      tree: viewOnlyTree,
      write: { out, err: vi.fn() },
    };
    await groupHelp(config, ["demo", "dash"]);
    const detail = out.mock.calls.map((call) => call[0]).join("");
    expect(detail).toContain("Painel [interativo]");
    expect(detail).toContain("Requer um terminal interativo");
    out.mockClear();
    await groupHelp(config, ["demo"]);
    expect(out.mock.calls.map((call) => call[0]).join("")).toContain("[interativo]");
  });

  test("a command with a handler is not marked", async () => {
    const config = setup();
    await groupHelp(config, ["demo", "add"]);
    expect(config.out.mock.calls.map((call) => call[0]).join("")).not.toContain("interativo");
  });
});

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

  test("an option with an optional value is true without one and the value with one", async () => {
    const bare = await parseProgram(setup(), ["demo", "add", "a", "--resume"]);
    expect(bare).toMatchObject({ kind: "command", input: { options: { resume: true } } });
    const given = await parseProgram(setup(), ["demo", "add", "a", "--resume", "s1"]);
    expect(given).toMatchObject({ kind: "command", input: { options: { resume: "s1" } } });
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
