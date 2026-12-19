import type { BoundCommand, CommandData, CommandNode, CommandSource } from "@modular-cli/engine";
import { describe, expect, test } from "vitest";
import { groupHelp, groupInvocation, parseProgram, type ProgramConfig } from "./build-program.js";
import { extractGlobalFlags } from "./global-flags.js";
import { originLabel, usageErrorMessage } from "./ptbr-labels.js";

const source = (over: Partial<CommandSource> = {}): CommandSource => ({
  kind: "installed",
  packageName: "@acme/skills",
  addonId: "skills",
  origin: "tarball",
  trustTier: "community",
  declared: {},
  effective: { auth: false, env: [], spawn: [] },
  aboveCeiling: [],
  manifest: {
    id: "skills",
    apiVersion: 1,
    description: "d",
    commands: [],
    permissions: {},
    configFields: [],
  },
  enabled: true,
  cache: { status: "valid" },
  ...over,
});

const data = (over: Partial<CommandData> = {}): CommandData => ({
  path: ["skills", "list"],
  summary: "Lista as skills",
  args: [],
  options: [],
  ...over,
});

const leaf = (
  segment: string,
  command?: BoundCommand,
  children: CommandNode[] = [],
): CommandNode => ({
  segment,
  ...(command === undefined ? {} : { command }),
  children,
});

const tree = (): CommandNode[] => [
  leaf("skills", undefined, [
    leaf("list", {
      source: source(),
      data: data({
        description: "Mostra tudo",
        examples: ["modular-cli skills list --all"],
        args: [
          { name: "filter", description: "Filtro" },
          { name: "names", description: "Nomes", required: true, variadic: true },
        ],
        options: [
          { name: "all", short: "a", type: "boolean", description: "Todas" },
          { name: "limit", type: "number", description: "Máximo" },
          { name: "dry-run", type: "boolean" },
          { name: "tag", type: "string", required: true },
        ],
      }),
    }),
    leaf("show", { source: source(), data: data({ path: ["skills", "show"], summary: "Mostra" }) }),
  ]),
  leaf("addon-manager", undefined, [
    leaf("status", {
      source: source({ kind: "module", trustTier: "builtin" }),
      data: data({ path: ["addon-manager", "status"], summary: "Estado" }),
    }),
  ]),
  leaf("with-handler", { source: source(), data: data({ path: ["with-handler"], summary: "S" }) }, [
    leaf("sub", {
      source: source(),
      data: data({ path: ["with-handler", "sub"], summary: "Sub" }),
    }),
  ]),
];

const config = (out: string[] = [], err: string[] = []): ProgramConfig => ({
  version: "9.9.9",
  tree: tree(),
  write: { out: (text) => out.push(text), err: (text) => err.push(text) },
});

describe("REQ-CMD-02 extractGlobalFlags", () => {
  test("flags before, between and after the command path", () => {
    const flags = extractGlobalFlags([
      "--json",
      "skills",
      "--verbose",
      "list",
      "--no-tui",
      "--simulate-tui",
      "x",
    ]);
    expect(flags.flags).toEqual({
      json: true,
      noTui: true,
      simulateTui: true,
      verbose: true,
      debugTelemetry: false,
    });
    expect(flags.rest).toEqual(["skills", "list", "x"]);
    expect(flags.error).toBeUndefined();
  });

  test("defaults are all off", () => {
    expect(extractGlobalFlags(["skills", "list"]).flags).toEqual({
      json: false,
      noTui: false,
      simulateTui: false,
      verbose: false,
      debugTelemetry: false,
    });
  });

  test("REQ-TEL-08 --debug-telemetry is a global flag, before or after the path", () => {
    expect(extractGlobalFlags(["skills", "list", "--debug-telemetry"])).toMatchObject({
      flags: { debugTelemetry: true },
      rest: ["skills", "list"],
    });
    expect(extractGlobalFlags(["--debug-telemetry", "skills"]).flags.debugTelemetry).toBe(true);
    expect(extractGlobalFlags(["run", "--", "--debug-telemetry"])).toMatchObject({
      flags: { debugTelemetry: false },
      rest: ["run", "--", "--debug-telemetry"],
    });
  });

  test("--theme takes a value, separated or inline", () => {
    expect(extractGlobalFlags(["--theme", "light", "a"])).toMatchObject({
      flags: { theme: "light" },
      rest: ["a"],
    });
    expect(extractGlobalFlags(["a", "--theme=dark"])).toMatchObject({
      flags: { theme: "dark" },
      rest: ["a"],
    });
  });

  test.each([[["--theme"]], [["--theme", "--json"]], [["--theme="]]])(
    "a --theme without value is an error %j",
    (argv) => {
      expect(extractGlobalFlags(argv).error).toBe("A opção --theme requer um valor.");
    },
  );

  test("-h, --help, -V and --version stay for Commander", () => {
    expect(extractGlobalFlags(["-h", "--help", "-V", "--version"]).rest).toEqual([
      "-h",
      "--help",
      "-V",
      "--version",
    ]);
  });

  test("everything after -- belongs to the command", () => {
    expect(extractGlobalFlags(["run", "--", "--json", "--verbose"])).toMatchObject({
      flags: { json: false, verbose: false },
      rest: ["run", "--", "--json", "--verbose"],
    });
  });
});

describe("REQ-CMD-03 PT-BR labels", () => {
  test("origin label shows tier and origin, omitting the origin for builtin", () => {
    expect(originLabel({ addonId: "skills", trustTier: "community", origin: "tarball" })).toBe(
      "skills [community via tarball]",
    );
    expect(originLabel({ addonId: "skills", trustTier: "official", origin: "registry" })).toBe(
      "skills [official via registry]",
    );
    expect(originLabel({ addonId: "addon-manager", trustTier: "builtin" })).toBe(
      "addon-manager [builtin]",
    );
    expect(originLabel({ addonId: "x", trustTier: "builtin", origin: "registry" })).toBe(
      "x [builtin]",
    );
  });

  test.each([
    [
      "commander.unknownOption",
      "error: unknown option '--unknown'",
      "Opção desconhecida '--unknown'.",
    ],
    ["commander.unknownCommand", "error: unknown command 'zzz'", "Comando desconhecido 'zzz'."],
    [
      "commander.missingArgument",
      "error: missing required argument 'names'",
      "Argumento obrigatório ausente 'names'.",
    ],
    [
      "commander.optionMissingArgument",
      "error: option '--limit <valor>' argument missing",
      "A opção '--limit <valor>' requer um valor.",
    ],
    [
      "commander.missingMandatoryOptionValue",
      "error: required option '--tag <valor>' not specified",
      "A opção obrigatória '--tag <valor>' não foi informada.",
    ],
    ["commander.excessArguments", "error: too many arguments", "Argumentos em excesso."],
    ["commander.conflictingOption", "error: x cannot be used with y", "Opções em conflito."],
    ["commander.other", "error: something", "something"],
  ])("%s", (code, english, expected) => {
    expect(usageErrorMessage(code, english)).toBe(expected);
  });

  test("an invalid argument keeps its detail in PT-BR", () => {
    expect(
      usageErrorMessage(
        "commander.invalidArgument",
        "error: option '--limit <valor>' argument 'x' is invalid. Esperado um número.",
      ),
    ).toContain("é inválido");
  });
});

describe("REQ-CMD-01/03 the Commander program", () => {
  test("a leaf command is selected with its path, args and options mapped by declared name", async () => {
    const parsed = await parseProgram(config(), [
      "skills",
      "list",
      "x",
      "a",
      "b",
      "--all",
      "--limit",
      "5",
      "--tag",
      "t",
      "--dry-run",
    ]);
    expect(parsed).toMatchObject({ kind: "command", path: ["skills", "list"] });
    if (parsed.kind !== "command") return;
    expect(parsed.input).toEqual({
      args: { filter: "x", names: ["a", "b"] },
      options: { all: true, limit: 5, "dry-run": true, tag: "t" },
    });
  });

  test("short options and omitted ones", async () => {
    const parsed = await parseProgram(config(), ["skills", "list", "-a", "f", "n1", "--tag=t"]);
    if (parsed.kind !== "command") throw new Error("not selected");
    expect(parsed.input.options).toMatchObject({ all: true, tag: "t" });
    expect(parsed.input.options["limit"]).toBeUndefined();
  });

  test("--version prints the manifest version and exits 0", async () => {
    const out: string[] = [];
    expect(await parseProgram(config(out), ["--version"])).toEqual({ kind: "exit", exitCode: 0 });
    expect(out.join("").trim()).toBe("9.9.9");
    expect(await parseProgram(config(), ["-V"])).toEqual({ kind: "exit", exitCode: 0 });
  });

  test("a --version option of a command is not taken by the program version", async () => {
    const withUpdate: ProgramConfig = {
      ...config(),
      tree: [
        leaf("self", undefined, [
          leaf("update", {
            source: source({ kind: "module", trustTier: "builtin" }),
            data: data({
              path: ["self", "update"],
              summary: "Atualiza a CLI",
              options: [{ name: "version", type: "string" }],
            }),
          }),
        ]),
      ],
    };
    const parsed = await parseProgram(withUpdate, ["self", "update", "--version", "9.9.9"]);
    if (parsed.kind !== "command") throw new Error(`not selected: ${parsed.kind}`);
    expect(parsed.input.options["version"]).toBe("9.9.9");
  });

  test("help is in PT-BR", async () => {
    const out: string[] = [];
    expect(await parseProgram(config(out), ["--help"])).toEqual({ kind: "exit", exitCode: 0 });
    const text = out.join("");
    expect(text).toContain("Uso:");
    expect(text).toContain("Opções:");
    expect(text).toContain("Comandos:");
    expect(text).toContain("Mostra a ajuda");
    expect(text).toContain("--json");
    expect(text).toContain("Mostra a versão da CLI");
    expect(text).not.toContain("Usage:");
    expect(text).not.toContain("display help");
  });

  test("a command help shows its origin (community via tarball)", async () => {
    const out: string[] = [];
    await parseProgram(config(out), ["skills", "list", "--help"]);
    const text = out.join("");
    expect(text).toContain("Origem: skills [community via tarball]");
    expect(text).toContain("Argumentos:");
    expect(text).toContain("Mostra tudo");
    expect(text).toContain("Exemplos:");
    expect(text).toContain("modular-cli skills list --all");
  });

  test("a built-in command help omits the origin", async () => {
    const out: string[] = [];
    await parseProgram(config(out), ["addon-manager", "status", "--help"]);
    expect(out.join("")).toContain("Origem: skills [builtin]");
  });

  test("a group that has its own handler is a command, and its subcommands work", async () => {
    expect(await parseProgram(config(), ["with-handler"])).toMatchObject({
      kind: "command",
      path: ["with-handler"],
    });
    expect(await parseProgram(config(), ["with-handler", "sub"])).toMatchObject({
      kind: "command",
      path: ["with-handler", "sub"],
    });
  });

  test("an unknown option is a PT-BR usage error naming it", async () => {
    expect(
      await parseProgram(config(), ["skills", "list", "--unknown", "--tag", "t", "n"]),
    ).toEqual({
      kind: "usage-error",
      message: "Opção desconhecida '--unknown'.",
    });
  });

  test.each([
    [["skills", "nope"], "Comando desconhecido 'nope'."],
    [["skills", "list", "--tag", "t"], "Argumento obrigatório ausente 'names'."],
    [["skills", "list", "n"], "A opção obrigatória '--tag <valor>' não foi informada."],
    [["skills", "list", "n", "--tag"], "A opção '--tag <valor>' requer um valor."],
    [["skills", "show", "extra"], "Argumentos em excesso."],
  ])("usage error for %j", async (argv, message) => {
    expect(await parseProgram(config(), argv)).toEqual({ kind: "usage-error", message });
  });

  test("a non-numeric number option is a usage error", async () => {
    const parsed = await parseProgram(config(), [
      "skills",
      "list",
      "n",
      "--tag",
      "t",
      "--limit",
      "abc",
    ]);
    expect(parsed).toMatchObject({ kind: "usage-error" });
    expect(parsed.kind === "usage-error" && parsed.message).toContain("Esperado um número.");
  });

  test("usage errors write nothing themselves: the shell decides how to show them", async () => {
    const out: string[] = [];
    const err: string[] = [];
    await parseProgram(config(out, err), ["skills", "list", "--unknown"]);
    expect(out).toEqual([]);
    expect(err).toEqual([]);
  });

  test("the root and a group without a handler are group invocations", async () => {
    expect(await parseProgram(config(), [])).toEqual({ kind: "group", path: [] });
    expect(await parseProgram(config(), ["skills"])).toEqual({ kind: "group", path: ["skills"] });
    expect(groupInvocation(tree(), ["skills", "list"])).toBeUndefined();
    expect(groupInvocation(tree(), ["with-handler"])).toBeUndefined();
    expect(groupInvocation(tree(), ["zzz"])).toBeUndefined();
  });

  test("groupHelp prints the help of the root or of a group to stdout", async () => {
    const out: string[] = [];
    await groupHelp(config(out), []);
    expect(out.join("")).toContain("Comandos:");
    expect(out.join("")).toContain("skills");
    const group: string[] = [];
    await groupHelp(config(group), ["skills"]);
    expect(group.join("")).toContain("list");
    expect(group.join("")).toContain("show");
  });

  test("a group's help lists its subcommands in PT-BR", async () => {
    const out: string[] = [];
    await parseProgram(config(out), ["skills", "--help"]);
    expect(out.join("")).toContain("Comandos:");
  });
});
